# Helping with Crambook

Crambook is free, and students with an exam in two days depend on it. Whatever you make better, they all get. You don't have to be a programmer.

## Three ways

**Tell us something.** A fault, a wrong sentence, an idea: [open an issue](https://github.com/iammarxg/crambook/issues/new/choose). A short form asks what you did, what happened, and which phone or computer you have. Stuck? There is one for questions too.

**Let your agent do it.** Did you change something while you made your own site, and it is good? Tell your agent: "Give this back to Crambook." It prepares everything and shows it to you before it is sent. You need no GitHub account for that.

**Open a pull request.** [AGENTS.md](AGENTS.md) says how everything here is made. It is written for people and for AI agents. The short version:

```
git clone https://github.com/iammarxg/crambook && cd crambook
npm run build            # nothing to install. Commit engine.json and version.json with your change
npm run example          # the example site, on http://127.0.0.1:8799
npm run check            # runs what your change can break. For the pages it needs, once: pip install playwright pymupdf && playwright install chromium webkit firefox
```

With an agent, begin like this: "Read AGENTS.md to the end, then …"

## What happens then

A bot checks your pull request within a few minutes and writes down what is still to fix, where and how. Push again and it looks again, as often as you like. When everything passes, an AI called CodeRabbit reads the change and says what it would do differently, and then a person reads it. That can take some days, above all during our own exams.

You changed something because of CodeRabbit and want it to look again? Write `@coderabbitai review` as a comment. It has only a few reviews to give each hour, so it may ask you to wait.

**One change in each pull request**, and for everything that looks different a picture from a computer and one from a phone. The bot takes them of the main pages. Of a menu or a dialog you add them yourself. Small ones are looked at first, because they are quick to read.

For something large, open an issue first. It would be a pity if you worked for a week on something that is already being made.

## The licence

Crambook may be used, shared and changed for free, but not sold ([LICENSE](LICENSE)). With a pull request or a tip you give **your part** under the [MIT licence](LICENSE-CONTRIBUTIONS): it stays yours, and everyone, the maintainer too, may use it for anything, also commercially. That way nobody has to be asked again when something changes. Only send what is yours to give: no slides, no exam papers, no texts or pictures of others.

## Being kind

People here are students, many write in a second language, and it may be somebody's first pull request. Talk about the work, not the person, and explain instead of correcting. Whoever insults others is out.
