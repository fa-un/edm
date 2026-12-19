#!/usr/bin/env python3
"""Create and verify a one-year temporary Mailcow alias for MyMeet."""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timezone
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen


BASE_URL = "https://mail.iqdoctor.mywire.org"
DEFAULT_MAILBOX = "admin@iqdoctor.pro"
DEFAULT_DOMAIN = "iqdoctor.mywire.org"
DEFAULT_VALIDITY_HOURS = 8760
TIMEOUT_SECONDS = 20


class MailcowError(RuntimeError):
    pass


def request(method: str, path: str, api_key: str, payload: dict | None = None):
    body = None if payload is None else json.dumps(payload).encode("utf-8")
    headers = {"X-API-Key": api_key, "Accept": "application/json"}
    if body is not None:
        headers["Content-Type"] = "application/json"
    req = Request(f"{BASE_URL}{path}", data=body, headers=headers, method=method)
    try:
        with urlopen(req, timeout=TIMEOUT_SECONDS) as response:
            raw = response.read()
            status = response.status
    except HTTPError as exc:
        raw = exc.read()
        status = exc.code
    except (URLError, TimeoutError) as exc:
        raise MailcowError(f"Mailcow request failed ({type(exc).__name__}); check connectivity and API URL.") from None

    parsed = None
    if raw.strip():
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            parsed = None
    return status, parsed, raw


def aliases_for(mailbox: str, api_key: str) -> list[dict]:
    path = f"/api/v1/get/time_limited_aliases/{quote(mailbox, safe='@') }"
    status, data, raw = request("GET", path, api_key)
    if status < 200 or status >= 300:
        raise MailcowError(f"Mailcow GET verification failed (HTTP {status}).")
    if not raw.strip():
        raise MailcowError("Mailcow GET returned an empty body; alias state is unknown.")
    if isinstance(data, dict):
        # Mailcow may return {} when no aliases exist; other objects are not a list.
        if not data:
            return []
        raise MailcowError("Mailcow GET returned an unexpected object; inspect aliases in the UI before retrying.")
    if not isinstance(data, list) or any(not isinstance(item, dict) for item in data):
        raise MailcowError("Mailcow GET returned an unexpected response; inspect aliases before retrying.")
    return data


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mailbox", default=DEFAULT_MAILBOX, help=f"delivery mailbox (default: {DEFAULT_MAILBOX})")
    parser.add_argument("--domain", default=DEFAULT_DOMAIN, help=f"alias domain (default: {DEFAULT_DOMAIN})")
    parser.add_argument("--validity-hours", type=int, default=DEFAULT_VALIDITY_HOURS,
                        help="alias lifetime in hours (default: 8760 / one year)")
    parser.add_argument("--description", help="required Mailcow description; defaults to a unique timestamp")
    args = parser.parse_args()

    key = os.environ.get("MAILCOW_API_KEY", "").strip()
    if not key:
        parser.error("MAILCOW_API_KEY is unset; source the private API-key file first")
    if "@" not in args.mailbox or args.domain != DEFAULT_DOMAIN:
        parser.error(f"mailbox must be an email address and domain must be {DEFAULT_DOMAIN}")
    if not 1 <= args.validity_hours <= 87600:
        parser.error("validity-hours must be between 1 and 87600")
    description = args.description or f"Temporary MyMeet alias created {datetime.now(timezone.utc).isoformat(timespec='seconds')}"

    try:
        before = aliases_for(args.mailbox, key)
        existing_addresses = {item.get("address") for item in before}
        if any(item.get("description") == description for item in before):
            raise MailcowError("That description already exists; inspect current aliases before creating another.")

        status, response, _ = request(
            "POST",
            "/api/v1/add/time_limited_alias",
            key,
            {
                "username": args.mailbox,
                "domain": args.domain,
                "validity": args.validity_hours,
                "description": description,
            },
        )

        # POST can return HTTP 200 with an empty body even when nothing happened.
        # Always query the authoritative list before reporting success or retrying.
        try:
            after = aliases_for(args.mailbox, key)
        except MailcowError as exc:
            raise MailcowError(f"POST returned HTTP {status}; follow-up verification failed: {exc} Do not retry until inspected.") from None

        created = [
            item for item in after
            if item.get("address") not in existing_addresses
            and item.get("goto") == args.mailbox
            and item.get("description") == description
        ]
        if len(created) != 1:
            server_note = ""
            if isinstance(response, list):
                messages = [str(x.get("msg", "")) for x in response if isinstance(x, dict) and x.get("msg")]
                if messages:
                    server_note = f" Mailcow: {', '.join(messages)}."
            raise MailcowError(
                f"POST returned HTTP {status}, but GET found {len(created)} matching new aliases.{server_note} "
                "Inspect the alias list before retrying; no automatic retry was made."
            )

        alias = created[0]
        print(f"Created and verified: {alias['address']}")
        print(f"Delivery mailbox: {alias.get('goto', args.mailbox)}")
        print(f"Description: {description}")
        validity = alias.get("validity")
        if isinstance(validity, (int, float)) and validity > 0:
            expiry = datetime.fromtimestamp(validity, timezone.utc).astimezone()
            print(f"Expires: {expiry.isoformat(timespec='minutes')}")
        else:
            print("Expiry: not returned; inspect Mailcow before relying on the alias lifetime.")
        return 0
    except MailcowError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
