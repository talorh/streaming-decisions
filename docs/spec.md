# What it does

Decisions helps a family choose something to watch from the Australian streaming services it already has. It's at https://decisions.talor.org. How it works inside is in [architecture.md](architecture.md).

## Who it's for

A family on the couch with a phone, who can't agree or can't remember the name. Someone says what they feel like, in their own words, and gets a few good answers they can watch now without paying more.

**What it has to be**

- **Right.** A few titles that fit beat a long list. Taking 15 seconds is fine if the answer is better.
- **Watchable now.** Only what's included with a service that's switched on.
- **Clever about how people talk.** Jokes, quotes, bad spelling, silly headlines and long rambles all work.
- **Honest.** It says why it chose something, how well it fits, and when it isn't sure.
- **Free of anything that doesn't work.**

## The door

A visitor passes Cloudflare Turnstile once, which is usually only a moment's wait, then isn't asked again for 30 days on that device. They go on to the page they wanted. There are no accounts, and no admin area.

## My services

Switches for 14 services. Everything else on the site uses only what's on.

| Subscriptions | Free |
|---|---|
| Netflix, Stan, Binge, Disney+, Prime Video, HBO Max, Apple TV, Paramount+ | ABC iview, SBS On Demand, 7plus, 9Now, 10, Tubi |

- All are on until someone chooses. The choice is saved as it's made, on that device, for a year.
- Apple TV and Prime Video also rent and sell titles. Those aren't shown: only what comes with the subscription.

## Home

One title fills the screen, a different one each day. Under it are rows: popular this week, new, for the family, leaving soon, comedy, series, crime, action, true stories and highly rated. A row with fewer than 4 titles is left out.

## Browse

Movies or TV shows, by genre, in order of popular, top rated or newest. 48 at a time, with more on request.

## Find

One box takes anything, up to a long description over several lines. Enter searches, and Shift and Enter starts a new line.

**A name.** A title, an actor or a director ("Adam Sandler movies") is answered straight away. What's only on services that are switched off is listed underneath.

**A description.** The AI answers:

- **Best matches**: up to 5, best first. Each says why it suits them and how well: "Spot on", "Strong match" or "Partly matches".
- **You might also like**: at least 2 rows of others wherever the services have enough, each headed with its reason, such as "Underdogs who win big". What they asked about comes first, and there's a row for a star when the matches share one.
- A line saying so when the title they mean, or its sequel, is on a service that's switched off or isn't on any.

| They say | They get |
|---|---|
| "pro golfer eats pieces of shit for breakfast" | *Happy Gilmore*, then its sequel |
| "reader needs t-t-today junior" | *Billy Madison* |
| "water distribution engineer dominates college football" | *The Waterboy* |
| "something silly like Happy Gilmore" | others with that humour, not *Happy Gilmore* itself |
| "an Adam Sandler movie the kids can watch" | only his, and only ones fine for children |
| "scary but not gory, date night" | tense ones without gore |
| "My 5 year old and 9 year old, they get scared easily, under 90 minutes" | gentle, short, and right for the youngest |

**The rules it keeps**

- A quote or a joke that points to one title puts that title first, then its series. Others with the same star are ideas, not matches.
- Anyone they name limits it to what that person is in.
- When children under about 12 are watching, only titles judged fine for them are offered, and never horror, war or crime. A story about children isn't the same as children watching.
- It keeps to any length, age, place, or film or series they ask for.
- When the AI can't answer, it shows the closest titles and says so.
- Going back from a title shows the same answer again straight away. A link to a search from somewhere else waits for a tap before it asks.

## A title

What it's about, its year, length, rating, cast and makers; where to watch it, their services first, with a button that opens it there; when it's leaving; a search for its trailer on YouTube; and **More like this**, in rows that say why. Those take a few seconds the first time anyone opens that title.

## About

What the site is, where the listings come from, how suggestions work, and privacy.

## The look

- Black, charcoal and red, with large posters. Bebas Neue for headings and Figtree for everything else, both kept on the site.
- **The phone comes first.** A window at least 1024px wide with a mouse gets a sidebar, and a button switches to the phone's view and back.
- It can be added to a phone's Home Screen.
- Australian English in plain words.
- Buttons at least 44px, clear focus for a keyboard, names for screen readers, and less motion for anyone who asks their device for it.

## Privacy

- Two cookies: that they passed the check, and which services they have.
- What they search for isn't stored or logged. It goes to an AI model on Cloudflare to be answered.
- Only the day's number of suggestions is counted, against codes that don't say who they are.
- Posters load from Movie of the Night, which can see a device's address but not the page.
- Search engines are asked not to list the site.

## Keeping up to date

The catalogue refreshes itself every night: what's new, what has gone and what's leaving. It also fills in older and less popular titles a bit at a time, within the month's allowance. Nobody has to do anything.

## Left out on purpose

- **Sport.** No free source lists what's on, and a switch that finds nothing isn't wanted.
- **Rent, buy and paid add-on channels.** The site is for what they already pay for.
- **G, PG and M classifications.** The listings have none, so the site says to check before children watch.
- **Accounts, watch lists and history.** Nothing to sign in to, and nothing kept.

## How good it is

Before a change to the AI is released, 50 real searches are run and read: 47 or more have to be right. The latest result is in the [changelog](../CHANGELOG.md) when it changes something a family would notice.
