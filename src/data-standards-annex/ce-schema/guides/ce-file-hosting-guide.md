---
title: Hosting your CE file for the CE Explorer harvester
---

# Hosting your CE file for the CE Explorer harvester

CE Explorer collects each agency's categorical exclusion (CE) file with an
automated program called the **harvester**. The harvester downloads your file
from your website once a week. This guide lists what your web team needs to set
up so that download works. The file itself must follow the CE data standard; see
the [guide to updating CE data files](ce-data-file-update-guide.md).

**Checked against:** CE Explorer's harvester as of December 2026. The limits below
are the harvester's, not the data standard's, and may change; the Permitting
Innovation Center updates this guide when they do.

Most problems come from security tools that block programs that aren't web
browsers. If the file opens in your browser but the harvester can't download
it, start with [Let the harvester through](#let-the-harvester-through).

## What the harvester needs

| Requirement | Why |
|---|---|
| **A public `https://` address** | The harvester only uses HTTPS and won't send a password, token or cookie. |
| **No sign-in or bot challenge** | The harvester is a program, not a browser. It can't sign in, keep cookies, run JavaScript or solve a CAPTCHA, so a "checking your browser" page stops it. |
| **A valid TLS certificate, TLS 1.2 or newer** | Certificate errors stop the download. |
| **A `200 OK` response with the file itself** | Any other status (`403`, `404`, `500`) counts as a failed download. A web page saying "not found" or "access denied" also fails. |
| **Redirects only within the same host** | A redirect from `www.agency.gov/a` to `www.agency.gov/b` is fine. A redirect to another host, even `agency.gov` without `www` or a CDN or cloud-storage host, is refused. At most 5 redirects. |
| **A response within 30 seconds** | Slower responses count as failed. |
| **A file under 50 MB** | Larger files are refused. CE files are usually 1–3 MB. |
| **UTF-8 JSON without a byte-order mark (BOM)** | A BOM at the start makes the file unreadable. Most tools save without one; check if the file was saved from Windows Notepad or Excel. |

We recommend serving the file as `Content-Type: application/json`. The
harvester doesn't require it, but it helps browsers and other tools.

## Use one permanent address

Publish each new version **at the same address, replacing the old file.** The
harvester only knows the address we register for your agency. A new address,
such as a file name with a date in it, means we have to change our
configuration before the update is picked up.

## Let the harvester through

Many agency sites sit behind a CDN or web application firewall (for example
Akamai, Cloudflare or AWS WAF) that blocks programs it doesn't recognize. If
yours does, add an allow rule for the harvester. Limit the rule to your CE
file's address.

**Match on the User-Agent.** Every request from the harvester sends a
User-Agent like this one:

```
ce-explorer-harvester/0.0.0 (+mailto:ce-explorer@gsa.gov) HarvesterBot python-requests/2.33.0
```

The version numbers change over time, so don't match the whole string. Match on
either of these parts, whichever your tool handles best:

- **`ce-explorer-harvester/`**, the harvester's name;
- **`HarvesterBot`**, for bot-management tools that only allow programs that
  identify themselves as bots.

**Don't rely on IP addresses.** The harvester runs on GitHub Actions hosted
machines, whose IP addresses change from run to run. An IP allowlist will block
it sooner or later.

**Limit the rule to your CE file.** Anyone can send this User-Agent, so a rule
that matches it everywhere on your site would let other programs through too.
Scope the rule to the file's path, and to the path a redirect sends it to, if
any. The harvester only ever requests the address registered for your agency,
plus any same-host redirect from it, so it needs nothing else. Your security
team may want to review the rule.

**What to expect:** one request per scheduled run (currently weekly, Mondays at
06:00 UTC), plus an occasional manual run by the Permitting Innovation Center.

## Test it

Run this from any computer, using your file's address. It sends a User-Agent
like the harvester's and prints the status code and the type of what came back:

```
curl -sS -o /dev/null -w '%{http_code} %{content_type}\n' -A 'ce-explorer-harvester/1.0 (+mailto:ce-explorer@gsa.gov) HarvesterBot' https://www.agency.gov/path/to/ce-source.json
```

- **`200 application/json`**: the harvester can reach the file. Another type,
  such as `text/plain`, also works, as long as it isn't `text/html`.
- **`403`, or `200 text/html`**: a security tool is blocking the harvester, or
  sending a web page instead of the file. See
  [Let the harvester through](#let-the-harvester-through).
- **`404`**: nothing is at that address. Check the address and that the file is
  published.
- **`301` or `302`**: the address redirects. This is fine if it stays on the
  same host. To see where it goes, run the command again with `-L -w '%{url_effective}\n'`.

A security tool may treat your computer differently from GitHub's machines. A
`200` from your desk is a strong sign, but the first scheduled harvest is the
real test. We'll tell you if it fails.

## If a download fails

Nothing is lost. CE Explorer keeps showing the last version of your CEs it
accepted, and the Permitting Innovation Center gets an alert. We'll contact you
with the status code and the time of the failed request so your web team can
find it in their logs.

## Before you tell us the file is ready

- [ ] The file is at its permanent `https://` address.
- [ ] The test command above prints `200`, and not `text/html`.
- [ ] Any CDN or firewall rule matches `ce-explorer-harvester/` or `HarvesterBot` in the User-Agent, not IP addresses, and applies only to the CE file's address.
- [ ] Any redirect stays on the same host.
- [ ] The file is UTF-8 JSON without a BOM, under 50 MB.

Send the address to **e-nepa@ceq.eop.gov**.
