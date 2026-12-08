# Upgrade notes

What an owner must know before upgrading to a release: what changes on their host by itself, and
what was lost and cannot be put back. One Markdown file per note (not this README), written in the
pull request that makes the change. `scripts/release/changelog.ts` puts every note added since the
previous release at the top of the next release's notes, under "Before you upgrade", so a note
appears once, in the release that first carries it.
