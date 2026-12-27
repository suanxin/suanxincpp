# Security Policy

## Supported Versions

Security updates are provided for the latest release on the default branch.

## Reporting a Vulnerability

SuanxinCPP executes user-supplied C++ code inside a WebAssembly virtual machine in the browser (never on a backend server). Even so, we take sandbox safety, denial-of-service protections (such as infinite loops / recursion guards), and XSS/HTML rendering safety in frontend components seriously.

Please **do not** disclose security vulnerabilities in public issues. Instead:

1. Use GitHub's **Private Vulnerability Reporting** ("Security" tab -> "Report a vulnerability") on this repository; or
2. Contact the maintainers privately via the security contact listed in the repository profile.

Please include:
- A description of the vulnerability and its impact
- Minimal C++ snippet or reproduction steps
- Affected package/version (`@suanxin/*` or `suanxincpp-*` crate)

We aim to acknowledge reports within 72 hours.
