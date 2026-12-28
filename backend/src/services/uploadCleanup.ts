import { ListingModel } from "../models/Listing.js";
import { UserModel } from "../models/User.js";
import { deleteStoredUpload } from "./fileStorage.js";
import { deleteStreamVideo } from "./cloudflareStream.js";

/**
 * Deleting files people threw away, without ever deleting one still in use.
 *
 * The same file can be referenced in two places at once: a draft (User.draftAssets)
 * and the listing created from that draft (the listing copies the draft's URLs).
 * So nothing is deleted on the strength of one reference going away; every delete
 * first checks that no listing and no draft still points at the file.
 *
 * All of it is best-effort: a failed delete is logged and left for the weekly sweep,
 * never surfaced to the user whose action triggered it.
 */

async function fileInUse(url: string): Promise<boolean> {
  const [listing, draft] = await Promise.all([
    ListingModel.exists({ $or: [{ photoUrls: url }, { "tenancyAgreement.url": url }] }),
    UserModel.exists({ $or: [{ "draftAssets.photos": url }, { "draftAssets.tenancyAgreement.url": url }] }),
  ]);
  return Boolean(listing || draft);
}

async function videoInUse(streamId: string): Promise<boolean> {
  const [listing, draft] = await Promise.all([
    ListingModel.exists({ $or: [{ "video.streamId": streamId }, { "uploadedVideo.streamId": streamId }] }),
    UserModel.exists({ $or: [{ "draftAssets.video.streamId": streamId }, { "draftAssets.uploadedVideo.streamId": streamId }] }),
  ]);
  return Boolean(listing || draft);
}

/** Call AFTER the references have been removed from the database. */
export async function discardFilesIfUnused(urls: (string | undefined | null)[]): Promise<number> {
  let deleted = 0;
  for (const url of new Set(urls.filter((u): u is string => Boolean(u)))) {
    try {
      if (await fileInUse(url)) continue;
      if (await deleteStoredUpload(url)) deleted++;
    } catch (err) {
      console.error("[cleanup] couldn't delete", url, err);
    }
  }
  return deleted;
}

/** Call AFTER the reference has been removed from the database. */
export async function discardVideoIfUnused(streamId: string | undefined | null): Promise<boolean> {
  if (!streamId) return false;
  try {
    if (await videoInUse(streamId)) return false;
    // Videos in object storage are identified by their URL; Stream ids have no slash.
    if (streamId.includes("/")) await deleteStoredUpload(streamId);
    else await deleteStreamVideo(streamId);
    return true;
  } catch (err) {
    console.error("[cleanup] couldn't delete video", streamId, err);
    return false;
  }
}

/** Everything a draft holds, so it can be passed to the discard helpers once cleared. */
export function draftFiles(draft: any): { urls: string[]; streamIds: string[] } {
  return {
    urls: [...(draft?.photos ?? []), draft?.tenancyAgreement?.url].filter(Boolean),
    streamIds: [draft?.video?.streamId, draft?.uploadedVideo?.streamId].filter(Boolean),
  };
}

/**
 * Weekly sweep: listings still in "draft" (the poster filled in details but never
 * paid the commitment fee) more than DAYS old are deleted along with their files,
 * unless something else still uses those files. A poster coming back after a month
 * starts a fresh listing, which is what the consent step does anyway.
 */
export async function sweepAbandonedDrafts(days = 30, now = new Date()): Promise<{ listings: number; files: number; videos: number }> {
  const cutoff = new Date(now.getTime() - days * 24 * 3600_000);
  const stale = await ListingModel.find(
    { status: "draft", createdAt: { $lt: cutoff }, commitmentFeePaid: { $ne: true } },
    { photoUrls: 1, tenancyAgreement: 1, video: 1, uploadedVideo: 1 }
  ).lean();

  let files = 0;
  let videos = 0;
  for (const listing of stale) {
    await ListingModel.deleteOne({ _id: listing._id, status: "draft" });
    files += await discardFilesIfUnused([...(listing.photoUrls ?? []), listing.tenancyAgreement?.url]);
    for (const id of [listing.video?.streamId, listing.uploadedVideo?.streamId]) {
      if (await discardVideoIfUnused(id)) videos++;
    }
  }
  return { listings: stale.length, files, videos };
}
