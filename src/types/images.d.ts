// Lets pictures be imported before a build has written next-env.d.ts, which
// is not in git: the type check on GitHub runs first.
/// <reference types="next/image-types/global" />
