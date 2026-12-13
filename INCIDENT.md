# Incident plan

What to do if the site is defaced or an account is taken over. The site owner handles it.
The site stores no visitor data.

## Signs

- The live site shows content you didn't publish.
- A commit, deployment or sign-in you don't recognise.
- A password-reset or new-device email you didn't ask for.

## 1. Stop the damage

- **Undo a bad deploy:** Vercel project overview > Production Deployment > **Instant Rollback** >
  pick the last good one > Confirm. The free Hobby plan can only go back one deployment.
- **Take the site offline:** Vercel project > Settings > General > **Pause Project**. Visitors see
  an error until **Resume Project**. Use this if rollback isn't enough.

## 2. Lock the accounts

Use a device you trust. Do email first, because it can reset the others.

1. **Email:** new password, sign out other sessions, check forwarding rules and recovery details.
2. **GitHub:** new password; review sessions, SSH keys, tokens and authorised apps (including
   GitHub CLI) and remove what you don't need. Check that 2FA methods are still yours.
3. **Vercel:** new password; remove unknown tokens, members and connected apps.
4. **This laptop:** `gh auth logout`, and stop any AI agent with access to the repo.

## 3. Find out what changed

- GitHub security log, and `git fetch && git log origin/main` for unknown commits.
- Vercel activity log and deployment list.
- Note the time and what you saw before changing anything else.

## 4. Fix and restore

- Undo a bad commit with `git revert <commit>` and push. Force pushes to `main` are blocked.
- If GitHub can't be trusted, restore from a local copy you know is good.
- After a rollback, new pushes don't go live until you promote a deployment again
  (**Manage** on the Production Deployment panel).

## 5. Afterwards

- Open the live site and check every page.
- Write down how it happened and what stops it next time.

## Try it once

After the first deployment, do one practice rollback and one pause, and check that pausing works
on your plan.
