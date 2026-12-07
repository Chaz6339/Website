# GSAP (vendored)

`gsap.min.js` and `ScrollTrigger.min.js` are unmodified copies of
`dist/gsap.min.js` and `dist/ScrollTrigger.min.js` from the npm package
`gsap@3.15.1` (pinned; served from this repo, never from a CDN).

- Tarball integrity (npm registry):
  `sha512-63yjWRFWj3QRP1UOuD8kcidCcy3nxb1mMRpwHr/xJRvPfm9GtWOXFAYUiL0ro1fgPq2nY53LR+98pAgy9BumBg==`
- To upgrade: `npm pack gsap@<version>` in a temp dir, copy the two minified
  files here, and update the version above and the `@license` headers check.

## License

License notice as shipped in the `gsap` package (`package.json` and `README.md`):

> Standard 'no charge' license: https://gsap.com/standard-license.
>
> GreenSock's standard "no charge" license can be viewed at
> https://gsap.com/standard-license.
>
> Copyright (c) 2008-2026, GreenSock. All rights reserved.

Each minified file also keeps its original `@license` header.
