import type { FastifyInstance } from "fastify";
import { notifyAdminsOfSubmission } from "../services/submissionAlert.js";
import { createHash } from "node:crypto";
import { z } from "zod";
import { ListingModel } from "../models/Listing.js";
import { UserModel } from "../models/User.js";
import { ApplicationModel } from "../models/Application.js";
import { toListingDTO } from "../utils/dto.js";
import { BEDROOM_TYPES } from "../utils/listingTaxonomy.js";
import {
  computeFees,
  defaultMoveOutDate,
  computeCheckInDueDate,
  assertReadyForReview,
  listingMediaSet,
} from "../services/listingService.js";
import {
  LIVE_RULES,
  checkCapture,
  checkFix,
  isLivePin,
  liveCounts,
  liveMediaProblem,
  reviewItems,
  type Fix,
  type MediaMeta,
  type MediaSet,
} from "../utils/liveMedia.js";
import { verifyNin } from "../services/kyc.js";
import { resolveClientOrigin } from "../utils/requestOrigin.js";
import { sendEmail, listingSubmittedEmail } from "../services/email.js";
import { formatDurationLabel } from "../services/cloudflareStream.js";
import { storeVideo, isVideoUploadConfigured } from "../services/videoStore.js";
import { reverseGeocode } from "../services/googleMaps.js";
import { MAX_LISTING_EDITS, changesSomething, editsCount, editsLeft } from "../utils/editLimit.js";
import { listingTitle } from "../utils/listingTitle.js";
import { initializeTransaction } from "../services/paystack.js";
import { saveUpload } from "../services/fileStorage.js";
import { env } from "../config/env.js";
import { HttpError, badRequest, conflict, notFound } from "../utils/errors.js";
import { notifyApplicantsOfRent } from "../services/rentChange.js";
import { alertWatchlistPriceChange } from "../services/watchlistAlertService.js";
import { discardFilesIfUnused, discardVideoIfUnused, draftFiles } from "../services/uploadCleanup.js";
import { validateUpload } from "../utils/fileValidation.js";

async function readSingleFilePart(req: any): Promise<{ buffer: Buffer; filename: string } | null> {
  const file = await req.file();
  if (!file) return null;
  return { buffer: await file.toBuffer(), filename: file.filename };
}

function draftMediaSet(draft: any): MediaSet {
  return {
    pin: draft?.gps,
    photoUrls: [...(draft?.photos ?? [])],
    videoId: draft?.video?.streamId,
    meta: [...(draft?.mediaMeta ?? [])],
  };
}

/** The staged draft, or (with a listingId) one of the poster's own listings. */
async function mediaTarget(user: any, listingId?: string) {
  if (!listingId) {
    const fresh = await UserModel.findById(user._id);
    const draft: any = fresh?.draftAssets ?? {};
    return { listing: null, set: draftMediaSet(draft), uploadedVideo: draft.uploadedVideo };
  }
  const listing = /^[a-f0-9]{24}$/i.test(listingId)
    ? await ListingModel.findOne({ _id: listingId, occupantId: user._id })
    : null;
  if (!listing) throw notFound("Listing not found");
  if (listing.status === "leased") throw badRequest("This listing has been leased and can no longer be edited");
  return { listing, set: listingMediaSet(listing), uploadedVideo: listing.uploadedVideo };
}

function assertGalleryUnlocked(set: MediaSet) {
  const problem = liveMediaProblem(set);
  if (problem) throw new HttpError(403, `Gallery uploads are locked. ${problem}`);
}

/** A fixed, rejected listing goes back to review only once its live media is complete. */
function resubmitIfReady(listing: any) {
  if (listing.status === "rejected" && !liveMediaProblem(listingMediaSet(listing))) {
    listing.status = "pending_review";
    listing.rejectionReason = undefined;
    return true;
  }
  return false;
}

const listingQuery = z.object({ listingId: z.string().optional() });

export default async function postRoutes(app: FastifyInstance) {
  // POST /api/post/consent { agreedItems: string[] } — collected before any listing
  // exists in the v2 flow, so it's recorded on the occupant's account, not a listing.
  app.post("/api/post/consent", { preHandler: app.authenticate }, async (req, reply) => {
    const { agreedItems } = z.object({ agreedItems: z.array(z.string()) }).parse(req.body);
    const user = (req as any).currentUser;
    await UserModel.findByIdAndUpdate(user._id, {
      $set: { onboardingConsent: agreedItems },
      $push: { consentHistory: { items: agreedItems, agreedAt: new Date() } },
      // Consent is the start of every new listing, so start from an empty draft.
      // Before this, a second listing silently inherited the first one's photos,
      // video, tenancy agreement and map pin, because nothing ever cleared them.
      $unset: { draftAssets: "" },
    });
    // The old draft's files go too, unless a listing was created from them.
    const old = draftFiles(user.draftAssets);
    void discardFilesIfUnused(old.urls);
    for (const id of old.streamIds) void discardVideoIfUnused(id);
    reply.send({ success: true });
  });

  // GET /api/post/options: what the posting flow can offer on this server. The video
  // step is only shown when Cloudflare Stream is configured, so posters never hit an
  // upload that can't work.
  app.get("/api/post/options", { preHandler: app.authenticate }, async (_req, reply) => {
    reply.send({ videoEnabled: isVideoUploadConfigured() });
  });

  // POST /api/post/nin — multipart: `nin` field + `selfie` file part.
  app.post("/api/post/nin", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    const parts = req.parts();
    let nin = "";
    let selfieBuffer: Buffer | null = null;
    for await (const part of parts) {
      if (part.type === "file") selfieBuffer = await part.toBuffer();
      else if (part.fieldname === "nin") nin = String(part.value);
    }
    if (!nin || !selfieBuffer) throw badRequest("Both `nin` and a selfie image are required");
    validateUpload(selfieBuffer, { maxBytes: 8 * 1024 * 1024, kind: "image" });

    // A-fix: detect the same NIN already verified (passed) on a different account.
    const ninHash = createHash("sha256").update(nin).digest("hex");
    const existingHolder = await UserModel.findOne({
      _id: { $ne: user._id },
      "ninVerification.ninHash": ninHash,
      "ninVerification.status": "passed",
    });
    if (existingHolder) {
      throw badRequest("This NIN is already verified on a different GoodNeighbour account");
    }

    const result = await verifyNin({
      nin,
      selfieImageBase64: selfieBuffer.toString("base64"),
      expectedName: user.name,
    });
    await UserModel.findByIdAndUpdate(user._id, {
      $set: {
        ninVerified: result.status === "passed",
        ninVerification: {
          status: result.status,
          matchedName: result.matchedName,
          provider: result.provider,
          reference: result.reference,
          checkedAt: new Date(),
          ninHash,
        },
      },
    });
    // NIN is now an optional post-publish upgrade (the "Verified" badge), not a
    // precondition for publishing — so this can run after listings already exist.
    // Reflect a newly-passed check on every listing this occupant has already posted,
    // not just future ones.
    if (result.status === "passed") {
      await ListingModel.updateMany({ occupantId: user._id }, { $set: { "poster.ninVerified": true } });
    }
    reply.send({ success: true, status: result.status, matchedName: result.matchedName });
  });

  // GET /api/post/media?listingId= — what has been captured, and what is still locked.
  app.get("/api/post/media", { preHandler: app.authenticate }, async (req) => {
    const { listingId } = listingQuery.parse(req.query);
    const { set, uploadedVideo } = await mediaTarget((req as any).currentUser, listingId);
    const items = reviewItems({ ...set, uploadedVideoId: uploadedVideo?.streamId });
    return {
      serverNow: Date.now(), // the app stamps captures in server time, so a wrong phone clock doesn't matter
      pin: isLivePin(set.pin) ? { lat: set.pin.lat, lng: set.pin.lng } : null,
      photos: items.filter((i) => i.kind === "photo").map((i) => ({ url: i.url!, source: i.source })),
      liveVideo: items.some((i) => i.videoId === set.videoId && i.source === "live"),
      uploadedVideo: Boolean(uploadedVideo?.streamId),
      counts: liveCounts(set),
      galleryUnlocked: !liveMediaProblem(set),
      videoEnabled: isVideoUploadConfigured(),
      rules: LIVE_RULES,
    };
  });

  // POST /api/post/media/live — multipart. Text fields first (kind, lat, lng, accuracy,
  // capturedAt, listingId; for video also startLat, startLng, startAccuracy, seconds),
  // then the file. Everything is checked here, whatever the app already checked.
  app.post("/api/post/media/live", { preHandler: app.authenticate }, async (req, reply) => {
    // Taken before the body is read, so a slow upload doesn't age the capture.
    const receivedAt = Date.now();
    const user = (req as any).currentUser;
    const part = await req.file();
    if (!part) throw badRequest("A photo or video is required");
    const buffer = await part.toBuffer();
    const fields = Object.fromEntries(
      Object.entries(part.fields).map(([k, v]: [string, any]) => [k, v?.type === "field" ? v.value : undefined])
    );
    const body = z
      .object({
        kind: z.enum(["photo", "video"]),
        lat: z.coerce.number(),
        lng: z.coerce.number(),
        accuracy: z.coerce.number(),
        capturedAt: z.coerce.number(),
        listingId: z.string().optional(),
        startLat: z.coerce.number().optional(),
        startLng: z.coerce.number().optional(),
        startAccuracy: z.coerce.number().optional(),
        seconds: z.coerce.number().min(0).max(LIVE_RULES.maxVideoSeconds + 5).optional(),
      })
      .parse(fields);

    const target = await mediaTarget(user, body.listingId);
    const pin = target.set.pin;
    if (!isLivePin(pin)) throw badRequest("Pin the property's location while you're there first.");

    const fix: Fix = { lat: body.lat, lng: body.lng, accuracyMeters: body.accuracy, capturedAt: new Date(body.capturedAt) };
    let problem = checkCapture(fix, pin, receivedAt);
    if (!problem && body.kind === "video") {
      if (body.startLat === undefined || body.startLng === undefined || body.startAccuracy === undefined) {
        throw badRequest("The video is missing the location where recording started. Record it again.");
      }
      problem = checkCapture(
        { lat: body.startLat, lng: body.startLng, accuracyMeters: body.startAccuracy, capturedAt: fix.capturedAt },
        pin,
        receivedAt
      );
    }
    if (problem) throw badRequest(problem);

    const meta = (key: string): MediaMeta => ({ ...fix, key, kind: body.kind, source: "live", addedAt: new Date() });

    if (body.kind === "photo") {
      validateUpload(buffer, { maxBytes: 10 * 1024 * 1024, kind: "image" });
      if (target.set.photoUrls.length >= LIVE_RULES.maxPhotos) {
        throw badRequest(`A listing can have at most ${LIVE_RULES.maxPhotos} photos`);
      }
      const url = await saveUpload("listing-photos", part.filename, buffer);
      if (target.listing) {
        await ListingModel.updateOne({ _id: target.listing._id }, { $push: { photoUrls: url, mediaMeta: meta(url) } });
      } else {
        await UserModel.updateOne(
          { _id: user._id },
          { $push: { "draftAssets.photos": url, "draftAssets.mediaMeta": meta(url) } }
        );
      }
    } else {
      if (!isVideoUploadConfigured()) throw new HttpError(503, "Video uploads aren't available right now. Try again later.");
      validateUpload(buffer, { maxBytes: 80 * 1024 * 1024, kind: "video" });
      const isWebm = buffer.subarray(0, 4).toString("hex") === "1a45dfa3";
      const isMp4 = buffer.subarray(4, 8).toString("ascii") === "ftyp";
      if (!isWebm && !isMp4) throw badRequest("That recording isn't a video we can read. Record it again.");
      const uploaded = await storeVideo(buffer, part.filename);
      const video = { streamId: uploaded.streamId, url: uploaded.url, durationLabel: formatDurationLabel(body.seconds ?? 0) };
      const replaced = target.set.videoId;
      if (target.listing) {
        await ListingModel.updateOne(
          { _id: target.listing._id },
          { $set: { video }, $push: { mediaMeta: meta(video.streamId) } }
        );
      } else {
        await UserModel.updateOne(
          { _id: user._id },
          { $set: { "draftAssets.video": video }, $push: { "draftAssets.mediaMeta": meta(video.streamId) } }
        );
      }
      void discardVideoIfUnused(replaced);
    }

    if (target.listing?.status === "rejected") {
      const updated = await ListingModel.findById(target.listing._id);
      if (updated) {
        const resubmitted = resubmitIfReady(updated);
        await updated.save();
        if (resubmitted) void notifyAdminsOfSubmission({ listingId: updated._id, listingTitle: updated.title, posterName: user.name });
      }
    }
    reply.send({ success: true });
  });

  // POST /api/post/video?listingId= — a video from the gallery. Only after the live
  // media is in; it sits alongside the live video and never replaces it.
  app.post("/api/post/video", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    if (!isVideoUploadConfigured()) throw new HttpError(503, "Video uploads aren't available right now.");
    const { listingId } = listingQuery.parse(req.query);
    const part = await readSingleFilePart(req);
    if (!part) throw badRequest("A video file is required");
    const target = await mediaTarget(user, listingId);
    assertGalleryUnlocked(target.set);
    validateUpload(part.buffer, { maxBytes: 80 * 1024 * 1024, kind: "video" });

    const uploaded = await storeVideo(part.buffer, part.filename);
    const video = { streamId: uploaded.streamId, url: uploaded.url, durationLabel: formatDurationLabel(uploaded.duration) };
    const meta: MediaMeta = { key: video.streamId, kind: "video", source: "uploaded", addedAt: new Date() };
    if (target.listing) {
      await ListingModel.updateOne({ _id: target.listing._id }, { $set: { uploadedVideo: video }, $push: { mediaMeta: meta } });
    } else {
      await UserModel.updateOne(
        { _id: user._id },
        { $set: { "draftAssets.uploadedVideo": video }, $push: { "draftAssets.mediaMeta": meta } }
      );
    }
    void discardVideoIfUnused(target.uploadedVideo?.streamId);
    reply.send({ success: true });
  });

  // DELETE /api/post/video?listingId= — removes the gallery video only; the live one stays.
  app.delete("/api/post/video", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    const { listingId } = listingQuery.parse(req.query);
    const target = await mediaTarget(user, listingId);
    if (target.listing) await ListingModel.updateOne({ _id: target.listing._id }, { $unset: { uploadedVideo: "" } });
    else await UserModel.updateOne({ _id: user._id }, { $unset: { "draftAssets.uploadedVideo": "" } });
    void discardVideoIfUnused(target.uploadedVideo?.streamId);
    reply.send({ success: true });
  });

  // POST /api/post/photos — multipart, one or more image files. Primary listing media
  // for now (video upload above is still fully functional, just not used by the
  // current flow — see docs on why). Appends to draftAssets.photos; call multiple
  // times to add more, or DELETE /api/post/photos/:index to remove one.
  app.post("/api/post/photos", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    const { set } = await mediaTarget(user);
    const parts = req.files();
    const uploadedUrls: string[] = [];
    for await (const part of parts) {
      const buffer = await part.toBuffer();
      assertGalleryUnlocked(set);
      validateUpload(buffer, { maxBytes: 10 * 1024 * 1024, kind: "image" });
      if (set.photoUrls.length + uploadedUrls.length >= LIVE_RULES.maxPhotos) {
        throw badRequest(`A listing can have at most ${LIVE_RULES.maxPhotos} photos`);
      }
      const url = await saveUpload("listing-photos", part.filename, buffer);
      uploadedUrls.push(url);
    }
    if (uploadedUrls.length === 0) throw badRequest("At least one photo is required");

    const updated = await UserModel.findByIdAndUpdate(
      user._id,
      {
        $push: {
          "draftAssets.photos": { $each: uploadedUrls },
          "draftAssets.mediaMeta": {
            $each: uploadedUrls.map((key) => ({ key, kind: "photo", source: "uploaded", addedAt: new Date() })),
          },
        },
      },
      { new: true }
    );
    reply.send({ success: true, photoUrls: updated?.draftAssets?.photos ?? [] });
  });

  // DELETE /api/post/photos/:index — remove one staged photo before the listing exists.
  app.delete("/api/post/photos/:index", { preHandler: app.authenticate }, async (req, reply) => {
    const { index } = req.params as { index: string };
    const user = (req as any).currentUser;
    const photos = [...(user.draftAssets?.photos ?? [])];
    const i = Number(index);
    if (Number.isNaN(i) || i < 0 || i >= photos.length) throw badRequest("Invalid photo index");
    const [removed] = photos.splice(i, 1);
    await UserModel.findByIdAndUpdate(user._id, { $set: { "draftAssets.photos": photos } });
    void discardFilesIfUnused([removed]);
    reply.send({ success: true, photoUrls: photos });
  });

  // POST /api/post/:listingId/photos — add photos to an EXISTING listing (edit flow).
  // The draft-photo route above only stages photos before a listing exists.
  app.post("/api/post/:listingId/photos", { preHandler: app.authenticate }, async (req, reply) => {
    const { listingId } = req.params as { listingId: string };
    const user = (req as any).currentUser;
    const listing = await ListingModel.findOne({ _id: listingId, occupantId: user._id });
    if (!listing) throw notFound("Listing not found");
    if (listing.status === "leased") throw badRequest("This listing has been leased and can no longer be edited");

    const uploadedUrls: string[] = [];
    for await (const part of req.files()) {
      const buffer = await part.toBuffer();
      assertGalleryUnlocked(listingMediaSet(listing));
      validateUpload(buffer, { maxBytes: 10 * 1024 * 1024, kind: "image" });
      uploadedUrls.push(await saveUpload("listing-photos", part.filename, buffer));
    }
    if (uploadedUrls.length === 0) throw badRequest("At least one photo is required");
    if ((listing.photoUrls?.length ?? 0) + uploadedUrls.length > 12) {
      throw badRequest("A listing can have at most 12 photos");
    }

    listing.photoUrls = [...(listing.photoUrls ?? []), ...uploadedUrls];
    for (const key of uploadedUrls) listing.mediaMeta.push({ key, kind: "photo", source: "uploaded", addedAt: new Date() });
    const resubmitted = resubmitIfReady(listing);
    await listing.save();
    if (resubmitted) void notifyAdminsOfSubmission({ listingId: listing._id, listingTitle: listing.title, posterName: user.name });
    reply.send({ success: true, photoUrls: listing.photoUrls });
  });

  // DELETE /api/post/:listingId/photos/:index — remove one photo from an existing
  // listing. At least one photo must remain.
  app.delete("/api/post/:listingId/photos/:index", { preHandler: app.authenticate }, async (req, reply) => {
    const { listingId, index } = req.params as { listingId: string; index: string };
    const user = (req as any).currentUser;
    const listing = await ListingModel.findOne({ _id: listingId, occupantId: user._id });
    if (!listing) throw notFound("Listing not found");
    if (listing.status === "leased") throw badRequest("This listing has been leased and can no longer be edited");

    const photos = [...(listing.photoUrls ?? [])];
    const i = Number(index);
    if (!Number.isInteger(i) || i < 0 || i >= photos.length) throw badRequest("Invalid photo index");
    if (photos.length <= 1) throw badRequest("A listing needs at least one photo — add a new one before removing this");
    const before = liveCounts(listingMediaSet(listing)).photos;
    const [removed] = photos.splice(i, 1);
    const after = liveCounts({ ...listingMediaSet(listing), photoUrls: photos }).photos;
    // A submitted or published listing can't drop below the live-photo minimum.
    if (["pending_review", "flagged", "live"].includes(listing.status) && after < before && after < LIVE_RULES.minLivePhotos) {
      throw badRequest("Add another live photo before removing this one.");
    }
    listing.photoUrls = photos;
    const resubmitted = resubmitIfReady(listing);
    await listing.save();
    if (resubmitted) void notifyAdminsOfSubmission({ listingId: listing._id, listingTitle: listing.title, posterName: user.name });
    void discardFilesIfUnused([removed]);
    reply.send({ success: true, photoUrls: photos });
  });

  // POST /api/post/tenancy-agreement — multipart file, staged on the occupant's account.
  app.post("/api/post/tenancy-agreement", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    const part = await readSingleFilePart(req);
    if (!part) throw badRequest("A file is required");
    validateUpload(part.buffer, { maxBytes: 15 * 1024 * 1024, kind: "document" });

    const url = await saveUpload("tenancy-agreements", part.filename, part.buffer);
    const nameMatch = user.ninVerification?.status === "passed";
    await UserModel.findByIdAndUpdate(user._id, {
      $set: { "draftAssets.tenancyAgreement": { url, nameMatch } },
    });
    void discardFilesIfUnused([user.draftAssets?.tenancyAgreement?.url]); // the one this replaced
    reply.send({ success: true, url });
  });

  // POST /api/post/location { lat, lng, accuracyMeters, capturedAt, listingId? } — the
  // live pin, taken at the property. A listing's pin can't be moved once taken live.
  app.post("/api/post/location", { preHandler: app.authenticate }, async (req, reply) => {
    const receivedAt = Date.now();
    const body = z
      .object({
        lat: z.number(),
        lng: z.number(),
        accuracyMeters: z.number(),
        capturedAt: z.number(),
        listingId: z.string().optional(),
      })
      .parse(req.body);
    const user = (req as any).currentUser;
    const gps = { lat: body.lat, lng: body.lng, accuracyMeters: body.accuracyMeters, capturedAt: new Date(body.capturedAt) };
    const problem = checkFix(gps, receivedAt);
    if (problem) throw badRequest(problem);

    if (body.listingId) {
      const { listing } = await mediaTarget(user, body.listingId);
      if (isLivePin(listing!.gps)) throw conflict("This listing is already pinned. Contact support if the pin is wrong.");
      const place = await reverseGeocode(gps.lat, gps.lng);
      if (!place) throw badRequest("We couldn't read the address at this pin. Try again in a minute.");
      await ListingModel.updateOne(
        { _id: listing!._id },
        {
          $set: {
            gps,
            location: place.formattedAddress,
            areaTag: place.areaTag,
            state: place.state,
            title: listingTitle(listing!.bedrooms, place.areaTag),
            addressFromPin: true,
          },
        }
      );
    } else {
      await UserModel.findByIdAndUpdate(user._id, {
        $set: { "draftAssets.gps": gps },
        $unset: { "draftAssets.manualLocation": "" },
      });
    }
    reply.send({ success: true, accuracyMeters: body.accuracyMeters });
  });

  // GET /api/post/address: what the staged pin will be published as.
  app.get("/api/post/address", { preHandler: app.authenticate }, async (req) => {
    const fresh = await UserModel.findById((req as any).currentUser._id);
    const pin = fresh?.draftAssets?.gps;
    if (!isLivePin(pin)) throw badRequest("Pin the property's location while you're there first.");
    const place = await reverseGeocode(pin.lat, pin.lng);
    if (!place) throw badRequest("We couldn't read the address at your pin. Try again in a minute.");
    return { areaTag: place.areaTag };
  });

  // POST /api/post/:listingId/renew: the poster confirms the home is still available.
  app.post("/api/post/:listingId/renew", { preHandler: app.authenticate }, async (req) => {
    const { listingId } = req.params as { listingId: string };
    const { listing } = await mediaTarget((req as any).currentUser, listingId);
    const moveOutDate = defaultMoveOutDate();
    await ListingModel.updateOne(
      { _id: listing!._id },
      {
        $set: {
          moveOutDate,
          "lifecycle.checkInDueAt": computeCheckInDueDate(moveOutDate),
          "lifecycle.reconfirmed": true,
          "lifecycle.flaggedForReview": false,
        },
      }
    );
    return { success: true };
  });

  // POST /api/post/details — creates the draft Listing, pulling in everything staged
  // on the occupant's account so far. serviceFee/viewingDeposit/balancePayment are
  // computed server-side from `price` (B1 fix — see computeFees), never trusted from
  // the client, and never from the optional/informational `agencyFee`.
  app.post("/api/post/details", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    if (user.role === "admin") throw badRequest("Admin accounts can't post listings");

    // A-fix: rate limit listing creation per occupant — previously uncapped, so a
    // compromised or bad-faith account could spam listings with no friction at all.
    const since = new Date();
    since.setHours(since.getHours() - 24);
    const recentCount = await ListingModel.countDocuments({ occupantId: user._id, createdAt: { $gte: since } });
    if (recentCount >= env.listingCreationLimitPer24h) {
      throw badRequest(
        `You've reached the limit of ${env.listingCreationLimitPer24h} new listings per 24 hours. Try again later.`
      );
    }

    const body = z
      .object({
        price: z.number().positive(),
        agencyFee: z.number().positive().optional(),
        bedrooms: z.enum(BEDROOM_TYPES),
        description: z.string().default(""),
        tags: z.array(z.string()).default([]),
      })
      .parse(req.body);

    const draft = user.draftAssets ?? {};
    const mediaProblem = liveMediaProblem(draftMediaSet(draft));
    if (mediaProblem) throw badRequest(mediaProblem);
    const fees = computeFees({ price: body.price });
    const savings = body.agencyFee !== undefined ? body.agencyFee - fees.serviceFee : undefined;
    const moveOutDate = defaultMoveOutDate();

    // The address and title come from the live pin only.
    if (!isLivePin(draft.gps)) throw badRequest("Pin the property's location while you're there first.");
    const place = await reverseGeocode(draft.gps.lat, draft.gps.lng);
    if (!place) throw badRequest("We couldn't read the address at your pin. Try again in a minute.");

    const listing = await ListingModel.create({
      occupantId: user._id,
      title: listingTitle(body.bedrooms, place.areaTag),
      description: body.description,
      location: place.formattedAddress,
      areaTag: place.areaTag,
      state: place.state,
      addressFromPin: true,
      bedrooms: body.bedrooms,
      price: body.price,
      agencyFee: body.agencyFee,
      serviceFeePercent: env.serviceFeePercentOfRent,
      serviceFee: fees.serviceFee,
      viewingDeposit: fees.viewingDeposit,
      balancePayment: fees.balancePayment,
      savings,
      status: "draft",
      moveOutDate,
      availableFromLabel: "Available now",
      tags: body.tags,
      poster: { name: user.name, ninVerified: user.ninVerified, movingOutLabel: "Moving out soon" },
      gps: draft.gps ?? undefined,
      video: draft.video ?? undefined,
      uploadedVideo: draft.uploadedVideo ?? undefined,
      mediaMeta: draft.mediaMeta ?? [],
      photoUrls: draft.photos ?? [],
      tenancyAgreement: draft.tenancyAgreement ?? undefined,
      onboardingConsent: user.onboardingConsent ?? [],
      lifecycle: { checkInDueAt: computeCheckInDueDate(moveOutDate), reconfirmed: true },
    });

    reply.send({ success: true, listingId: listing._id.toString() });
  });

  // POST /api/post/:listingId/inspection-slots { slots: string[] } — each entry is an
  // ISO datetime (from a real date+time picker on the frontend, not free text). The
  // display label is derived here, in Africa/Lagos time, so it's never left to
  // whatever the occupant happened to type.
  app.post("/api/post/:listingId/inspection-slots", { preHandler: app.authenticate }, async (req, reply) => {
    const { listingId } = req.params as { listingId: string };
    const { slots, append } = z
      .object({ slots: z.array(z.string().datetime()).min(1), append: z.boolean().optional() })
      .parse(req.body);
    const user = (req as any).currentUser;
    const listing = await ListingModel.findOne({ _id: listingId, occupantId: user._id });
    if (!listing) throw notFound("Listing not found");

    const now = new Date();
    const formatter = new Intl.DateTimeFormat("en-NG", {
      timeZone: "Africa/Lagos",
      weekday: "short",
      day: "2-digit",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
    const parsed = slots.map((iso) => new Date(iso));
    if (parsed.some((d) => d.getTime() <= now.getTime())) {
      throw badRequest("Inspection slots must be in the future");
    }

    const fresh = parsed.map((datetime) => ({
      label: formatter.format(datetime),
      datetime,
      status: "open",
    }));
    // Booked slots always survive (someone is coming). `append` keeps existing open
    // slots too; otherwise the open slots are replaced by the new list.
    const kept = listing.inspectionSlots.filter((s) => s.status === "booked" || append);
    listing.inspectionSlots = [...kept, ...fresh] as any;
    // A new slot is always open and in the future (checked above), so adding any
    // slot here means the "no open dates" condition no longer holds — clear the
    // reminder cooldown so a FUTURE expiry gets a fresh notification rather than
    // waiting out whatever was left of the 7-day window from last time.
    listing.slotsExpiredNotifiedAt = undefined;
    await listing.save();
    reply.send({ success: true });
  });

  // A listing can't go to review (or be paid for) until the poster's phone is
  // verified: renters and staff need a number that works. Sign-in lets people skip
  // adding one; this is where it's enforced. Checked before payment so nobody pays
  // the commitment fee and then gets stuck.
  const PHONE_REQUIRED_MESSAGE = "Verify your phone number before submitting a listing.";
  function requireVerifiedPhone(user: { phoneVerified?: boolean }) {
    if (!user.phoneVerified) throw new HttpError(403, PHONE_REQUIRED_MESSAGE);
  }

  // POST /api/post/:listingId/commitment-fee — flat ₦1,000, non-refundable (doc §3).
  // Paid via Paystack; commitmentFeePaid flips true once the webhook confirms payment.
  app.post("/api/post/:listingId/commitment-fee", { preHandler: app.authenticate }, async (req, reply) => {
    const { listingId } = req.params as { listingId: string };
    const user = (req as any).currentUser;
    const listing = await ListingModel.findOne({ _id: listingId, occupantId: user._id });
    if (!listing) throw notFound("Listing not found");
    requireVerifiedPhone(user);
    const mediaProblem = liveMediaProblem(listingMediaSet(listing));
    if (mediaProblem) throw badRequest(mediaProblem); // never take the fee for a listing that can't be submitted

    const init = await initializeTransaction({
      email: user.email,
      amountKobo: env.occupantCommitmentFee * 100,
      metadata: { type: "commitment_fee", listingId: listing._id.toString() },
      callbackUrl: `${resolveClientOrigin(req)}/post/review?listingId=${listing._id.toString()}`,
    });
    reply.send({ success: true, authorizationUrl: init.data.authorization_url, reference: init.data.reference });
  });

  // POST /api/post/:listingId/submit — moves the draft into pending_review once the
  // full checklist passes; admin approval (POST /api/admin/listings/:id/approve) is
  // the only path from there to `live`.
  app.post("/api/post/:listingId/submit", { preHandler: app.authenticate }, async (req, reply) => {
    const { listingId } = req.params as { listingId: string };
    const user = (req as any).currentUser;
    const listing = await ListingModel.findOne({ _id: listingId, occupantId: user._id });
    if (!listing) throw notFound("Listing not found");
    // A retry (double tap, lost response, back button) is a success, not an error.
    if (listing.status === "pending_review" || listing.status === "live") return reply.send({ success: true });
    if (listing.status !== "draft") throw badRequest("This listing can't be submitted");
    requireVerifiedPhone(user);

    assertReadyForReview(listing);
    listing.status = "pending_review";
    await listing.save();
    const { subject, html } = listingSubmittedEmail({ occupantName: user.name, listingTitle: listing.title });
    // Not awaited: a slow mail server must not leave the poster waiting on this screen.
    void sendEmail({ to: user.email, subject, html }).catch((err) => console.error("[submit] email failed", err));
    void notifyAdminsOfSubmission({ listingId: listing._id, listingTitle: listing.title, posterName: user.name });
    reply.send({ success: true });
  });

  // GET /api/post/my-listings — every listing this occupant has posted, regardless
  // of status (draft/pending_review/live/rejected/leased). Always returned with full
  // owner-level detail (see toListingDTO's isOwner handling) since it's their own data.
  app.get("/api/post/my-listings", { preHandler: app.authenticate }, async (req) => {
    const user = (req as any).currentUser;
    const listings = await ListingModel.find({ occupantId: user._id }).sort({ createdAt: -1 });
    const counts = await Promise.all(
      listings.map((l) => ApplicationModel.countDocuments({ listingId: l._id.toString() }))
    );
    return listings.map((l, i) =>
      toListingDTO(l, { applicantsCount: counts[i], isRegistered: true, isOwner: true })
    );
  });

  // PATCH /api/post/:listingId — edit an already-created listing. Only the fields a
  // poster would plausibly need to correct after the fact; photos/tenancy doc/location
  // go through their own dedicated upload routes above, not this one. Editing a
  // rejected listing moves it back to pending_review automatically so fixing the
  // problem and resubmitting is one step, not two.
  app.patch("/api/post/:listingId", { preHandler: app.authenticate }, async (req, reply) => {
    const { listingId } = req.params as { listingId: string };
    const user = (req as any).currentUser;
    const listing = await ListingModel.findOne({ _id: listingId, occupantId: user._id });
    if (!listing) throw notFound("Listing not found");
    if (listing.status === "leased") {
      throw badRequest("This listing has already been leased and can no longer be edited");
    }

    const body = z
      .object({
        price: z.number().positive().optional(),
        agencyFee: z.number().positive().optional(),
        bedrooms: z.enum(BEDROOM_TYPES).optional(),
        description: z.string().optional(),
        tags: z.array(z.string()).optional(),
      })
      .parse(req.body);

    // Posters may change the rent at any time. The fee is recalculated from the new
    // rent, and a renter who already applied tops up any difference if they take it.
    const oldPrice = listing.price;
    const priceChanged = body.price !== undefined && body.price !== oldPrice;

    if (!changesSomething(listing.toObject(), body)) {
      return reply.send({ success: true, editsLeft: editsLeft(listing.editCount) });
    }
    let used = listing.editCount ?? 0;
    if (editsCount(listing.status)) {
      // One atomic step, so two quick saves can't both take the last edit.
      const reserved = await ListingModel.findOneAndUpdate(
        { _id: listing._id, editCount: { $not: { $gte: MAX_LISTING_EDITS } } },
        { $inc: { editCount: 1 } },
        { new: true }
      );
      if (!reserved) {
        throw conflict(`You've used all ${MAX_LISTING_EDITS} edits on this listing. Contact support for more changes.`);
      }
      used = reserved.editCount ?? used + 1;
    }

    Object.assign(listing, body);
    if (body.bedrooms && listing.addressFromPin) listing.title = listingTitle(listing.bedrooms, listing.areaTag);
    if (priceChanged) {
      const fees = computeFees({ price: listing.price });
      listing.serviceFeePercent = env.serviceFeePercentOfRent;
      listing.serviceFee = fees.serviceFee;
      listing.viewingDeposit = fees.viewingDeposit;
      listing.balancePayment = fees.balancePayment;
    }
    if (priceChanged || body.agencyFee !== undefined) {
      listing.savings = listing.agencyFee !== undefined ? listing.agencyFee - listing.serviceFee : undefined;
    }
    const resubmitted = resubmitIfReady(listing);
    await listing.save();
    if (resubmitted) void notifyAdminsOfSubmission({ listingId: listing._id, listingTitle: listing.title, posterName: user.name });
    if (priceChanged) {
      const told = await notifyApplicantsOfRent(listing);
      if (listing.status === "live") void alertWatchlistPriceChange(listing, oldPrice, listing.price, told);
    }
    reply.send({ success: true, editsLeft: editsLeft(used) });
  });
}
