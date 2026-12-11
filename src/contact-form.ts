import { SITE } from "./config";

export function mountContactForm(): () => void {
  const form = document.getElementById("cform") as HTMLFormElement | null;
  const note = document.getElementById("cform-note");
  const submit = form?.querySelector<HTMLButtonElement>('button[type="submit"]');
  const submitLabel = submit?.querySelector(".cform__submit-label") ?? submit;
  const fields = form?.querySelector<HTMLFieldSetElement>(".cform__fields");
  if (!form || !note || !submit || !submitLabel || !fields) return () => {};
  form.noValidate = true;
  const lifecycle = new AbortController();
  let sending = false;

  const kind = form.querySelector<HTMLSelectElement>('[name="kind"]')!;
  const requested = new URLSearchParams(location.search).get("package");
  const linkedPackage = SITE.pricing.tiers.find(tier => tier.name === requested)?.name;
  const fieldNames = ["name", "email", "kind", "message"] as const;
  const draftKey = "shutterhaus-enquiry-draft-v1";
  const validChoice = (value: unknown) => Array.from(kind.options).some(option => option.value === value);
  let hasDraft = false;
  try {
    const draft = JSON.parse(sessionStorage.getItem(draftKey) || "null");
    if (draft?.fields && Date.now() - draft.at < 24 * 60 * 60 * 1000) {
      hasDraft = true;
      for (const key of fieldNames) {
        const field = form.elements.namedItem(key) as HTMLInputElement;
        const value = draft.fields[key];
        if (typeof value === "string" && (key !== "kind" || validChoice(value))) field.value = value;
      }
    }
  } catch { /* Storage can be disabled. */ }

  const saveDraft = () => {
    const values: Record<string, string> = {};
    for (const key of fieldNames) values[key] = (form.elements.namedItem(key) as HTMLInputElement).value;
    try { sessionStorage.setItem(draftKey, JSON.stringify({ at: Date.now(), fields: values })); } catch { /* optional */ }
  };
  // A fresh session link wins. A reload of this history entry keeps a later
  // choice the visitor made in the form, even when the URL still names the original.
  if (linkedPackage) {
    const entry = history.state?.enquiryChoice;
    kind.value = entry?.requested === linkedPackage && validChoice(entry.value) ? entry.value : linkedPackage;
    if (hasDraft) saveDraft();
  }
  const rememberChoice = () => {
    if (!linkedPackage) return;
    history.replaceState({ ...history.state, enquiryChoice: { requested: linkedPackage, value: kind.value } }, "");
  };
  const clearDraft = () => {
    try { sessionStorage.removeItem(draftKey); } catch { /* optional */ }
    if (history.state?.enquiryChoice) history.replaceState({ ...history.state, enquiryChoice: null }, "");
  };
  const emailHref = () => {
    const field = (key: string) => (form.elements.namedItem(key) as HTMLInputElement).value.trim();
    const subject = kind.value === "Not sure yet" ? "Photography enquiry" : `Enquiry — ${kind.value}`;
    const body = `${field("message")}\n\n— ${field("name")} (${field("email")})`;
    return `mailto:${SITE.contact.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };
  const showEmailLink = (message: string, label: string) => {
    const link = document.createElement("a");
    link.textContent = label;
    link.href = emailHref();
    note.replaceChildren(message, link);
  };
  const clearFieldError = (field: Element) => {
    field.removeAttribute("aria-invalid");
    field.removeAttribute("aria-describedby");
  };
  const showFieldError = (field: HTMLElement | null, message: string) => {
    note.textContent = message;
    field?.setAttribute("aria-invalid", "true");
    field?.setAttribute("aria-describedby", note.id);
    field?.focus();
  };
  form.addEventListener('input', event => {
    saveDraft();
    const fallback = note.querySelector("a");
    if (fallback) fallback.href = emailHref();
    const field = event.target;
    if (!(field instanceof Element) || !field.hasAttribute("aria-invalid")) return;
    clearFieldError(field);
    note.textContent = "";
  }, { signal: lifecycle.signal });
  kind.addEventListener("change", rememberChoice, { signal: lifecycle.signal });
  form.addEventListener("change", saveDraft, { signal: lifecycle.signal });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (sending) return;
    const fd = new FormData(form);
    const get = (k: string) => String(fd.get(k) ?? "").trim();

    // Honeypot. A real visitor cannot see or focus this field, so anything in it
    // came from a script filling every input it finds. Pretend it worked: a bot
    // told "sent" learns to retry with the field left empty, whereas an error
    // tells it the trap exists. Nothing is posted either way.
    if (get("_website")) {
      note.textContent = "Thanks, got it. I'll reply shortly.";
      form.reset();
      clearDraft();
      return;
    }

    form.querySelectorAll("[aria-invalid]").forEach(clearFieldError);
    if (!get("name") || !get("email") || !get("message")) {
      const missing = ["name", "email", "message"].find((key) => !get(key));
      showFieldError(form.querySelector<HTMLElement>(`[name="${missing}"]`), "Please fill in name, email and message.");
      return;
    }

    // Reject malformed addresses. Domain spelling and delivery are the server's
    // job; this only rejects things that are definitely not addresses.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(get("email"))) {
      showFieldError(form.querySelector<HTMLElement>('[name="email"]'), "That email address doesn't look right. Check it?");
      return;
    }

    if (!form.reportValidity()) return;

    if (SITE.contact.formEndpoint) {
      saveDraft();
      sending = true;
      form.setAttribute("aria-busy", "true");
      fields.disabled = true;
      submit.disabled = true;
      submitLabel.textContent = "Sending…";
      note.textContent = "Sending your message…";
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        const res = await fetch(SITE.contact.formEndpoint, {
          method: "POST",
          headers: { Accept: "application/json" },
          body: fd,
          signal: AbortSignal.any([controller.signal, lifecycle.signal]),
        });
        if (lifecycle.signal.aborted) return;
        if (!res.ok) throw new Error(`form endpoint ${res.status}`);
        note.textContent = "Thanks, got it. I'll reply shortly.";
        form.reset();
        clearDraft();
        return;
      } catch {
        if (lifecycle.signal.aborted) return;
        showEmailLink("That didn't send. Try again or ", "email this enquiry");
        note.append(".");
        return;
      } finally {
        clearTimeout(timeout);
        sending = false;
        form.removeAttribute("aria-busy");
        fields.disabled = false;
        submit.disabled = false;
        submitLabel.textContent = "Send message";
        if (!lifecycle.signal.aborted && document.activeElement === document.body) note.focus();
      }
    }

    location.href = emailHref();
    showEmailLink("If your email app didn’t open, email me at ", SITE.contact.email);
  }, { signal: lifecycle.signal });
  return () => lifecycle.abort();
}
