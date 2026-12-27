# Changelog

What changed on the site, newest first.

## 27 Dec 2026
- [Fix] **Find:** "After the kids go to bed" no longer gets films for children
- [Fix] **Security:** A link to the check page can no longer send someone on to another site
- [Fix] **Security:** One connection can no longer use up everyone's suggestions or new More like this lists for the day, and opening pages has a limit
- [Fix] **Security:** A title's story is judged for children again when it changes
- [Enhancement] **Find:** A link to a search from somewhere else waits for a tap before it asks
- [Enhancement] **Find:** Looks through more titles for other ideas, and picks the best loved when several fit equally well
- [Fix] **Catalogue:** One listing with a date that isn't real no longer stops the night's update
- [Enhancement] **Project:** Regular security audits, a threat model, and fuller docs. The Workers are named after the repo
- [Fix] **Find:** A title the AI didn't mean no longer appears because it wrote the wrong number for the one it did
- [Enhancement] **Find:** Other ideas start with the subject you asked for, and a film and its series are listed once
- [Enhancement] **Find:** Several people can search at once, as two AI models share the work and stand in for each other
- [Enhancement] **Find:** There are always other ideas under the matches, even when the AI is slow, and half matches are left out when there are better ones
- [Feature] **Project:** The code is on GitHub under the MIT licence, and a push to main there deploys the site
- [Enhancement] **Find:** Matches and other ideas are better known, fit what you said more closely, and sit under headings that are true of them
- [Enhancement] **Find:** Works out hard jokes and quotes more reliably, by going with the first two of three readings
- [Enhancement] **Find:** Going back to your suggestions from a title shows them straight away
- [Fix] **Find:** Says when the title you mean, or one you searched for by name, is on a service you have switched off
- [Fix] **Find:** "Scary but not gory" no longer rules out scary films, and a quote is no longer treated as children watching
- [Fix] **Find:** Series named like Harry Potter, Mission: Impossible and The Lord of the Rings stay together
- [Fix] **Find:** When you quote one film, others with the same star are listed as other ideas, not as matches
- [Fix] **Find:** Understands "my 9yo" and "my son is 8"
- [Fix] **Titles:** An empty More like this is never kept
- [Fix] **Find:** A very long number in the search box can no longer tie the site up
- [Fix] **Find:** "Someone's shows" with none on your services goes to suggestions instead of a dead end
- [Enhancement] **Find:** "You might also like" has better known titles with a real reason, not just whatever sounds similar
- [Fix] **Find:** A strong match brings the rest of its series, so Happy Gilmore 2 comes with the first one
- [Enhancement] **Find:** Says when another in the series is on a service you have switched off

## 26 Dec 2026
- [Fix] **Find:** Clearing out titles that have left no longer holds up new ones in searches by story
- [Fix] **Find:** Searches by story take in new titles faster, without the index turning them away
- [Enhancement] **Services:** Only the well-known ones: BritBox, Acorn TV, AMC+, Shudder, Crunchyroll, hayu, MUBI and Kanopy are gone
- [Fix] **Titles:** More like this has one row for a star, never two
- [Fix] **Find:** Grown up cartoons are never offered to children: each title is judged for under 12s
- [Enhancement] **Titles:** More like this is chosen by what a title's fans love next, in rows that say why
- [Feature] **Titles:** A button finds the trailer on YouTube
- [Enhancement] **Catalogue:** Added the films and series about basketball
- [Fix] **Catalogue:** The nightly update no longer misses changes on busy days, and catches up after a gap
- [Fix] **Find:** Teenagers, grandparents and kids already in bed no longer limit the list to children's films
- [Fix] **Find:** Better matches are never listed below weaker ones, and the title you want more like is left out
- [Fix] **Services:** No longer says it saved when it didn't
- [Fix] **Find:** Long titles and descriptions no longer show an error
- [Feature] **Catalogue:** Fills in the titles still missing by itself, a few more each night
- [Enhancement] **Catalogue:** Added 272 well-known older films the first download missed
- [Enhancement] **Find:** Best matches are ranked by how well they fit, with other suggestions in groups that say why
- [Enhancement] **Find:** Waits longer to check its reading of a question, for more accurate suggestions
- [Enhancement] **Find:** Suggestions have their own skills for jokes and quotes, more like this, family night, little ones, moods, actors and series, and include sequels
- [Feature] **Decisions:** Browse, search and get suggestions for films and TV on your family's streaming services
