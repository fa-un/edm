// Paste this helper into the Codex cua_repl JavaScript context. It reads a
// fresh MyMeet authorization email from SOGo, fills the code into the matching
// MyMeet verification screen, and presses Confirm. Password setup is manual;
// generate the one-time value with scripts/password_handoff.py.

function parseSelectedMyMeetCode(snapshot, expectedRecipient, now = new Date()) {
  const emailPattern = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
  const toIndex = Math.max(snapshot.lastIndexOf("text To"), snapshot.lastIndexOf("generic: To"));
  if (toIndex < 0) throw new Error("selected message has no recipient header");

  const header = snapshot.slice(Math.max(0, toIndex - 1200), toIndex);
  const message = snapshot.slice(toIndex);
  if (!/hello@mymeet\.ai/i.test(header)) throw new Error("selected message is not from MyMeet");
  if (!/Your authorisation code/i.test(header)) throw new Error("selected message is not an authorization-code email");

  // SOGo renders recipient chips immediately below the To label. Restrict
  // matching to those first rows so footer links cannot look like recipients.
  const recipientBlock = message.split(/\r?\n/).slice(0, 8).join("\n");
  const recipients = [...new Set(recipientBlock.match(emailPattern) ?? [])];
  if (recipients.length !== 1 || recipients[0].toLowerCase() !== expectedRecipient.toLowerCase()) {
    throw new Error("selected message recipient does not match the requested alias");
  }

  const sentMatch = header.match(/(?:text|time:)\s+([A-Z][a-z]+,\s+[A-Z][a-z]+\s+\d{1,2},\s+\d{4}\s+\d{1,2}:\d{2}\s+[+-]\d{2}(?::?\d{2})?)/);
  if (!sentMatch) throw new Error("selected message timestamp could not be read");
  const timestampText = sentMatch[1].replace(/([+-]\d{2})$/, "$1:00");
  const sentAt = new Date(timestampText);
  if (Number.isNaN(sentAt.getTime())) throw new Error("selected message timestamp is invalid");
  const ageMs = now.getTime() - sentAt.getTime();
  if (ageMs < -2 * 60_000 || ageMs > 10 * 60_000) throw new Error("authorization email is outside the 10-minute freshness window");

  const codeMatch = message.match(/(?:button\s+)?["']?mymeet\.ai Your authorisation code\s+(\d{6})\b/i);
  if (!codeMatch) throw new Error("six-digit code not found in selected message body");
  return { code: codeMatch[1], recipient: recipients[0], sentAt: sentAt.toISOString() };
}

async function newestMyMeetCode(tab, expectedRecipient) {
  const pageUrl = new URL(await tab.url());
  const allowedSogoHosts = new Set(["mail.iqdoctor.mywire.org", "192.248.188.129"]);
  if (pageUrl.protocol !== "https:" || !allowedSogoHosts.has(pageUrl.hostname) || !pageUrl.pathname.includes("/SOGo/")) {
    throw new Error("SOGo tab must be open at the canonical host or approved IP fallback");
  }

  const initial = await tab.playwright.domSnapshot();
  if (!/list/i.test(initial) || !initial.includes("Your authorisation code")) {
    throw new Error("SOGo message list is not open");
  }
  // Close any previously selected email so its recipient header cannot satisfy
  // the wait below before the newly selected message has loaded.
  const closeButtons = tab.playwright.getByRole("button", { name: "Close", exact: true });
  if (await closeButtons.count()) await closeButtons.last().click();

  const candidates = tab.playwright.getByRole("button", {
    name: "Your authorisation code",
    exact: true,
  });
  const count = await candidates.count();
  for (let index = 0; index < count; index += 1) {
    await candidates.nth(index).click();
    await tab.playwright.getByText("To", { exact: true }).last().waitFor({
      state: "visible",
      timeout: 5_000,
    });
    const snapshot = await tab.playwright.domSnapshot();
    try {
      const parsed = parseSelectedMyMeetCode(snapshot, expectedRecipient);
      // The inbox is sorted newest first. Stop as soon as a fresh message for
      // the requested alias is found; continuing through older rows can leave
      // SOGo's side pane on an unrelated message and invalidate the selection.
      return parsed;
    } catch (error) {
      const reason = error instanceof Error ? error.message : "message_unreadable";
      if (reason === "selected message is not from MyMeet") continue;
      if (reason === "selected message is not an authorization-code email") continue;
      if (reason === "selected message recipient does not match the requested alias") continue;
      if (reason === "authorization email is outside the 10-minute freshness window") continue;
      throw error;
    }
  }
  throw new Error("no fresh MyMeet authorization email for the requested alias");
}

async function confirmNewestMyMeetCode(mailTab, myMeetTab, expectedRecipient) {
  if (!/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(expectedRecipient)) {
    throw new Error("a valid expected alias is required");
  }
  if (!expectedRecipient.toLowerCase().endsWith("@iqdoctor.mywire.org")) {
    throw new Error("the expected alias must use the current temporary-alias domain");
  }

  const myMeetUrl = new URL(await myMeetTab.url());
  if (myMeetUrl.origin !== "https://app.mymeet.ai" || !/\/(sign-up|sign-in)\/?$/i.test(myMeetUrl.pathname)) {
    throw new Error("MyMeet must be on its sign-up or sign-in verification screen");
  }

  let state = await myMeetTab.getAXState({ emit: false, disableDiffing: true });
  if (!state.includes("We sent verification code on your email")) {
    throw new Error("MyMeet is not waiting for an email verification code");
  }

  const parsed = await newestMyMeetCode(mailTab, expectedRecipient);
  const fieldIndexes = [...state.matchAll(/^\s*(\d+) text field \(settable\)/gm)]
    .map((match) => Number(match[1]));
  if (fieldIndexes.length !== 1) {
    throw new Error("verification screen must contain exactly one editable text field");
  }

  await myMeetTab.setValue(fieldIndexes[0], parsed.code);
  state = await myMeetTab.getAXState({ emit: false, disableDiffing: true });
  const currentUrl = new URL(await myMeetTab.url());
  if (currentUrl.origin !== "https://app.mymeet.ai") {
    throw new Error("MyMeet navigated away before verification could be confirmed");
  }

  if (state.includes("We sent verification code on your email")) {
    const confirmIndexes = [...state.matchAll(/^\s*(\d+) button Confirm$/gm)]
      .map((match) => Number(match[1]));
    if (confirmIndexes.length !== 1) {
      throw new Error("verification screen must contain exactly one Confirm button");
    }
    await myMeetTab.click(confirmIndexes[0]);
    state = await myMeetTab.getAXState({ emit: false, disableDiffing: true });
  }

  const finalUrl = await myMeetTab.url();
  return {
    recipient: parsed.recipient,
    sentAt: parsed.sentAt,
    submitted: true,
    verificationAdvanced: !state.includes("We sent verification code on your email"),
    finalUrl,
  };
}

// Example in the CUA context after defining the functions above:
// const tabs = await cua.listTabs({ browser: "iab" });
// const mailInfo = tabs.find((tab) => tab.url?.startsWith("https://mail.iqdoctor.mywire.org/SOGo/"));
// const myMeetInfo = tabs.find((tab) => tab.url?.startsWith("https://app.mymeet.ai/"));
// if (!mailInfo || !myMeetInfo) throw new Error("SOGo or MyMeet tab not found");
// const mailTab = await cua.getTab(mailInfo.id, { browser: "iab" });
// const myMeetTab = await cua.getTab(myMeetInfo.id, { browser: "iab" });
// const result = await confirmNewestMyMeetCode(mailTab, myMeetTab, "exact-alias-from-mailcow@iqdoctor.mywire.org");
// nodeRepl.write(JSON.stringify(result));
// Keep the helper callable after importing this file into the CUA REPL.
globalThis.confirmNewestMyMeetCode = confirmNewestMyMeetCode;
