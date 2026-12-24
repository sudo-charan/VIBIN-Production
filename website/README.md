# VIBIN public website

Static, dependency-free landing page using official VIBIN theme colors. A pinned model-viewer module loads CC0 tevy smartphone and basketball models; credits and CSS fallback visuals are on the page. The model module is only loaded on WebGL-capable browsers.

## Release contract
Publish a reviewed stable GitHub Release in this repository with a semantic version tag (e.g. v1.0.0), neither draft nor prerelease, and exactly one signed approved APK asset named VIBIN.apk or VIBIN-v1.0.0.apk. The site checks the public releases/latest endpoint on page load and on retry. It intentionally does not expose Expo preview builds, Action artifacts, test APKs or ambiguous/missing release assets. Never attach an internal test APK under an approved filename. Confirm production signing, package identity, compatibility, security and privacy checks before uploading.

The site does not need credentials and does not store user data. It uses public GitHub API and externally hosted 3D assets. GitHub API errors and missing releases fail closed.

Deploy the website/ directory as a static Vercel project; no install or build command required.