"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import s from "@/components/site/site.module.css";
import { useAuth } from "@/lib/auth-context";
import { sendContactForm } from "@/lib/api/support";
import { ApiError } from "@/lib/api-client";
import { SUPPORT_CATEGORIES, SUPPORT_CATEGORY_LABELS, type SupportCategory } from "@/lib/support-categories";
import { appHref } from "@/lib/hosts";

type Sent = { ticketNumber: number; id?: string; signedIn: boolean; email: string };

export function ContactForm() {
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [category, setCategory] = useState<SupportCategory | "">("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);

  // Signed-in users get their details filled in (they can still edit them).
  useEffect(() => {
    if (!user) return;
    setName((v) => v || user.name || "");
    setEmail((v) => v || (user.email && !user.email.endsWith("@househunter.invalid") ? user.email : ""));
    setPhone((v) => v || user.phone || "");
  }, [user]);

  // ?category=technical (and friends) preselects the topic.
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("category");
    if (c && (SUPPORT_CATEGORIES as readonly string[]).includes(c)) setCategory(c as SupportCategory);
  }, []);

  const tooShort = message.trim().length > 0 && message.trim().length < 10;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!category) return setError("Choose what your message is about.");
    if (message.trim().length < 10) return setError("Tell us a bit more (at least 10 characters).");
    setError(null);
    setSending(true);
    try {
      const res = await sendContactForm({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        category,
        message: message.trim(),
        website,
      });
      setSent({ ticketNumber: res.ticketNumber, id: res.id, signedIn: res.signedIn, email: email.trim() });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.status === 429
            ? "You've sent a few messages already. Please wait an hour, or reply on your existing ticket."
            : err.message
          : "We couldn't send that. Check your connection and try again."
      );
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <div className={s.success} role="status">
        <div className={s.kicker}>Message sent</div>
        <h2 className={`${s.h2} ${s.serif}`}>
          Ticket <em>#{sent.ticketNumber}</em> is open.
        </h2>
        {sent.signedIn ? (
          <p>
            Our team will reply in the app and by email. You can follow it in{" "}
            <a href={appHref(sent.id ? `/support/${sent.id}` : "/support")}>My support tickets</a>.
          </p>
        ) : (
          <p>
            We&apos;ve emailed <strong>{sent.email}</strong> a private link to this ticket. Use it to read our replies
            and answer. If it doesn&apos;t arrive in a few minutes, check your spam folder.
          </p>
        )}
        <div className={s.btnRow}>
          <a href={appHref("/")} className={s.btnGreen}>Back to browsing</a>
        </div>
      </div>
    );
  }

  return (
    <form className={s.form} onSubmit={submit} noValidate={false}>
      <div className={s.row2}>
        <label className={s.field}>
          <span className={s.label}>Your name</span>
          <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} autoComplete="name" />
        </label>
        <label className={s.field}>
          <span className={s.label}>Email</span>
          <input className={s.input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={120} autoComplete="email" />
          <span className={s.hint}>We reply here.</span>
        </label>
      </div>
      <div className={s.row2}>
        <label className={s.field}>
          <span className={s.label}>Phone <span className={s.hint}>(optional)</span></span>
          <input className={s.input} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} autoComplete="tel" />
        </label>
        <label className={s.field}>
          <span className={s.label}>What is it about?</span>
          <select className={s.select} value={category} onChange={(e) => setCategory(e.target.value as SupportCategory)} required>
            <option value="" disabled>Choose a topic</option>
            {SUPPORT_CATEGORIES.map((c) => (
              <option key={c} value={c}>{SUPPORT_CATEGORY_LABELS[c]}</option>
            ))}
          </select>
        </label>
      </div>
      <label className={s.field}>
        <span className={s.label}>Your message</span>
        <textarea
          className={s.textarea}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          required
          minLength={10}
          maxLength={4000}
          rows={7}
          placeholder="What happened, which listing (paste its link), and any payment reference."
        />
        <span className={s.hint}>{tooShort ? "A little more detail, please (at least 10 characters)." : `${message.length}/4000`}</span>
      </label>
      {/* Hidden from people; bots fill it in. */}
      <div className={s.honey} aria-hidden="true">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} name="website" />
        </label>
      </div>
      {error && <div className={s.error} role="alert">{error}</div>}
      <div className={s.btnRow}>
        <button type="submit" className={s.btnGreen} disabled={sending}>
          {sending ? "Sending…" : "Send message"}
        </button>
      </div>
      <p className={s.note}>
        By sending this you agree we can use your details to answer you, as described in our{" "}
        <Link href="/privacy">Privacy Policy</Link>.
      </p>
    </form>
  );
}
