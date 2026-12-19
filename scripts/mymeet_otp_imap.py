#!/usr/bin/env python3
"""Read a fresh MyMeet OTP from Mailcow IMAP; emit it only for the parent runner."""

import argparse
import email
import email.header
import html
import imaplib
import re
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from email.utils import getaddresses, parsedate_to_datetime


MAILBOX = "admin@iqdoctor.pro"
HOST = "mail.iqdoctor.mywire.org"
SERVICE = "mail.iqdoctor.mywire.org"
SENDER = "hello@mymeet.ai"
SUBJECT = "Your authorisation code"
MAX_AGE = timedelta(minutes=10)


class OTPError(Exception):
    pass


def keychain_password():
    result = subprocess.run(
        ["security", "find-internet-password", "-s", SERVICE, "-a", MAILBOX, "-w"],
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        check=False,
    )
    if result.returncode != 0 or not result.stdout:
        raise OTPError("mail_credentials_unavailable")
    return result.stdout.rstrip("\r\n")


def decode_header(value):
    try:
        return str(email.header.make_header(email.header.decode_header(value or "")))
    except (LookupError, UnicodeError, email.errors.HeaderParseError):
        return value or ""


def strip_html_markup(text):
    text = re.sub(r"(?is)<(script|style).*?</\1>", " ", text)
    text = re.sub(r"(?s)<[^>]+>", " ", text)
    return html.unescape(text)


def message_text(message):
    chunks = []
    parts = message.walk() if message.is_multipart() else [message]
    for part in parts:
        maintype = part.get_content_maintype()
        if maintype not in {"text", "html"}:
            continue
        payload = part.get_payload(decode=True)
        if payload is None:
            continue
        charset = part.get_content_charset() or "utf-8"
        try:
            text = payload.decode(charset, errors="replace")
        except LookupError:
            text = payload.decode("utf-8", errors="replace")
        # Some senders send an HTML document with a text/plain MIME type.
        if maintype == "html" or re.search(r"(?is)<(?:!doctype|html|div|span|p|table)\b", text):
            text = strip_html_markup(text)
        chunks.append(text)
    return "\n".join(chunks)


def address_is_exact(header_value, expected):
    addresses = [address.casefold() for _, address in getaddresses([header_value or ""]) if address]
    return expected.casefold() in addresses


def folder_names(connection):
    typ, rows = connection.list()
    if typ != "OK":
        raise OTPError("imap_folder_list_failed")
    names = {"INBOX"}
    for row in rows or []:
        if not isinstance(row, bytes):
            continue
        match = re.search(rb' "((?:[^"\\]|\\.)*)"\s*$', row)
        if match:
            try:
                names.add(match.group(1).decode("utf-8").replace('\\"', '"'))
            except UnicodeDecodeError:
                continue
    selected = []
    for name in names:
        leaf = name.rsplit("/", 1)[-1].casefold()
        if name.casefold() == "inbox" or leaf in {"junk", "spam"}:
            selected.append(name)
    return selected


def extract_code(body):
    normalized = re.sub(r"\s+", " ", body)
    patterns = [
        r"(?:mymeet\.ai\s+)?(?:your\s+)?(?:authorisation|authorization)\s+code\s*[:#-]?\s*(\d{6})\b",
        r"(?:your\s+)?code\s*[:#-]?\s*(\d{6})\b",
    ]
    for pattern in patterns:
        match = re.search(pattern, normalized, re.IGNORECASE)
        if match:
            return match.group(1)
    # HTML emails often put the code in a bare 6-digit block. Accept that only
    # when it is unambiguous; otherwise refuse rather than guess.
    fallback = re.findall(r"\b(\d{6})\b", normalized)
    if len(fallback) == 1:
        return fallback[0]
    return None


def newest_code(recipient):
    password = keychain_password()
    connection = None
    try:
        connection = imaplib.IMAP4_SSL(HOST, 993, timeout=15)
        typ, _ = connection.login(MAILBOX, password)
        if typ != "OK":
            raise OTPError("imap_authentication_failed")
        now = datetime.now(timezone.utc)
        search_day = (now - timedelta(days=1)).strftime("%d-%b-%Y")
        candidates = []
        for folder in folder_names(connection):
            typ, _ = connection.select(folder, readonly=True)
            if typ != "OK":
                continue
            typ, data = connection.search(None, "SINCE", search_day)
            if typ != "OK" or not data or not data[0]:
                continue
            ids = data[0].split()[-100:]
            for message_id in reversed(ids):
                typ, fetched = connection.fetch(message_id, "(BODY.PEEK[])")
                if typ != "OK":
                    continue
                raw = next((part[1] for part in fetched if isinstance(part, tuple) and isinstance(part[1], bytes)), None)
                if raw is None:
                    continue
                parsed = email.message_from_bytes(raw)
                sender = getaddresses([parsed.get("From", "")])
                if not any(address.casefold() == SENDER for _, address in sender):
                    continue
                if SUBJECT.casefold() not in decode_header(parsed.get("Subject", "")).casefold():
                    continue
                if not address_is_exact(parsed.get("To", ""), recipient):
                    continue
                try:
                    sent_at = parsedate_to_datetime(parsed.get("Date", ""))
                    if sent_at.tzinfo is None:
                        sent_at = sent_at.replace(tzinfo=timezone.utc)
                    sent_at = sent_at.astimezone(timezone.utc)
                except (TypeError, ValueError, OverflowError):
                    continue
                age = now - sent_at
                if age < -timedelta(minutes=2) or age > MAX_AGE:
                    continue
                code = extract_code(message_text(parsed))
                if code:
                    candidates.append((sent_at, code))
        if not candidates:
            raise OTPError("fresh_matching_otp_not_found")
        candidates.sort(key=lambda item: item[0], reverse=True)
        if len(candidates) > 1 and candidates[0][0] == candidates[1][0] and candidates[0][1] != candidates[1][1]:
            raise OTPError("ambiguous_matching_otps")
        return candidates[0][1]
    except (imaplib.IMAP4.error, OSError, TimeoutError):
        raise OTPError("imap_connection_failed")
    finally:
        password = ""
        if connection is not None:
            try:
                connection.logout()
            except Exception:
                pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--recipient", required=True)
    parser.add_argument("--for-playwright", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if not args.for_playwright:
        parser.error("this helper is called internally by mymeet_register.mjs")
    if not re.fullmatch(r"[A-Z0-9._%+-]+@iqdoctor\.mywire\.org", args.recipient, re.IGNORECASE):
        parser.error("recipient must be an alias at @iqdoctor.mywire.org")
    try:
        # Stdout is captured directly by the Playwright parent and never logged.
        sys.stdout.write(newest_code(args.recipient) + "\n")
        return 0
    except OTPError as exc:
        print("OTP_ERROR=" + str(exc), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
