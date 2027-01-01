// One line can break several rules. No copy of it, even in a test failure, may give a key away.
export const hide = s => String(s ?? '').replace(/\b(?:sk-[\w-]{16,}|AIza[\w-]{20,}|ghp_\w{20,}|github_pat_\w{20,}|(?:gsk|hf)_\w{20,}|(?:xai|csk|nvapi)-[\w-]{20,}|xox[bp]-[\w-]*)/g, '[key]');
