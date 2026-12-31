# A test with a few outside players

Tommie's decision of 31 December 2026: **no login. The link is public, and Tommie gives it to a few chosen people.** The game gets an address under `slopgames.stream`, and the home page of `slopgames.stream` links to it.

The steps are checked against Cloudflare's documentation of that day. Nobody has tried them on our account yet, so names of buttons may differ a little.

## What to know

- **Cloudflare Pages** hosts both pages for free. The browser of each tester downloads about 12 MB and runs the game itself.
- **Anybody who has the link can play and pass it on.** The home page asks search engines not to list it, but that is a request and not a lock.
- **Choose the final address before the first tester plays.** A saved game belongs to one address and does not move to another.
- `<project>.pages.dev` also stays open. Do not give it to testers, because a game saved there is missing at the real address.

## How it is published

The branch `release` holds only finished files: `game/` (the release from the 3D session) and `home/` (a copy of `slopgames/`). Cloudflare Pages is connected to the GitHub repository and publishes a folder whenever that branch changes. No GitHub Actions and no secret keys are needed. Tags such as `v0.1` mark the versions. **A push to `release` publishes, so it needs Tommie's yes each time.**

The repository is public, so everything in the branch is public, too.

## Steps for Tommie, once

Choose the Git connection from the start. A project made by dragging in files cannot be switched to it later.

### 1. The game
1. In the [Cloudflare dashboard](https://dash.cloudflare.com/), go to **Workers & Pages > Create application**, choose **Pages** and connect to Git.
2. Allow access to the repository `CommCap` only, and choose it.
3. Project name `commcap`, production branch `release`, no framework. Leave the build command empty. Root directory `game`, build output directory `/`.
4. After the first deployment, go to **Settings > Build > Branch control** and set preview branches to **None**. Otherwise every push to `stage-3` starts a deployment as well.
5. Choose **Custom domains > Set up a custom domain** and enter `commcap.slopgames.stream`. Because the domain is with Cloudflare, it adds the DNS record itself after you confirm. Do not add the record by hand first.

### 2. The home page
The same again with a second project: name `slopgames`, root directory `home`, address `slopgames.stream`.

### 3. Check on your phone, over mobile data
- `slopgames.stream` opens, and its button leads to the game
- the 3D town appears, and how long it takes
- close the browser and open it again: the game goes on
- **Town hall > Report a problem > Send the report** opens the share menu, and the file arrives

### New versions and the end of the test
- New version: the 3D session makes a release folder, and the game session puts it into `game/` on `release`, with a new tag. Cloudflare publishes it by itself. Saved games stay, because the address is the same.
- If a version is bad, choose an older deployment in the project and roll back to it.
- To take the game offline, delete its DNS record and remove the custom domain, then delete the project.

## Whom to invite

About five people who have not seen the game: at least one iPhone, one slower Android phone and one computer. At least two who do not usually play strategy games.

## Message to the testers

> Hi! Would you try a game I am working on? You lead a small town. You decide what gets paid for, and the town builds itself. It is unfinished, and I want to find out what is confusing.
>
> 1. Open **https://commcap.slopgames.stream**. You need no account. Please do not pass the link on yet.
> 2. Use Wi-Fi the first time. The game loads about 12 MB, and the town can take a minute to appear.
> 3. Choose **One town** and either system. Play until the first vote, after eight years in the game. Stop earlier if you have had enough, and tell me when and why.
> 4. Please play without asking me for help. If you get stuck, that is exactly what I want to know.
>
> Then answer three questions, in a few words:
> - Who in your town was unhappy, and why?
> - What did you do about it, and did it help?
> - Where did you not know what to do?
>
> If something breaks: open **Town hall**, then **Report a problem**. Send me the file it makes. It holds your game and the kind of browser and screen you use. The game sends nothing by itself.
>
> Your game is saved only in this browser. A private window forgets it.

## What we learn from it

- **Question 1 is the goal of stage 1:** a newcomer can say why somebody is unhappy and fix it without help. Good: four of five name a person and the reason that the game shows.
- From the reports: loading, pictures a second and faults for each device.
- Do not change the difficulty because of five people. Look for the same confusion in two or more of them.
