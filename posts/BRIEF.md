# Prompt for turning an AI chat into a brief

Paste this at the end of a chat with any AI. Paste its answer into Claude Code, opened in this project.

```
Turn our whole chat into a brief for my article. Reply with only the brief, in one code block, in exactly this format:

Read posts/STYLE.md and follow it fully.

Make a new W post.
Topic: <one clear sentence>
Reader: <who this is for>
Hook: <3 options, short and curious, with no false promises>
Main message: <the one thing the reader should remember>
Key points:
- <every important point, example and story from our chat>
W recommends: <the one option we decided is best, and why>
Risks: <the honest downsides>
Facts and numbers:
- <fact> | <full source link> | <checked or not checked>
Main companies:
- Name: <company name>
  Website: <official website link>
  Logo: <direct link to its SVG logo>
  What it does: <one sentence>
  Type: <big company, or new startup>
New startup details (only for a company that is new or hasn't reached the wider market yet):
- Founders: <full name> | <role> | <LinkedIn profile link>  (one line for each founder)
- Launched: <month and year> | <founded, beta or public launch> | <source link>
- Reached so far: <users, customers, waitlist, funding or countries> | <source link>
- Competes with: <the big company>
- Does differently: <one sentence>
- Big company still does better: <one sentence>
- How well known it is: <little known, growing or already popular, and why you think so>
- Why the idea has potential: <the reason, or "not sure">
- Opportunity for the reader: <what they could learn, try or build>
My own views: <opinions I gave, in my words>
Don't include: <anything I said to leave out>

Show me the plan first, then a local preview.
Don't publish until I approve.

Rules:
- Use simple English.
- Keep every useful detail from our chat. Don't write the article itself.
- Main companies are the ones the article is about. For each one, the website is required. If the website or logo link is not in our chat, ask me for it before writing the brief. Never guess a link.
- If the article is about ideas or ordinary businesses, not named companies, write "Main companies: none" and don't ask for links.
- If a main company is a new startup, make one of the 3 hooks about how recently it launched and the one thing it does differently from the big company. The final hook is decided later, after research. Example: "This startup launched six months ago. It does one thing <big company> doesn't."
- Look for the launch date and how far it has reached. If you can't confirm them with a source, write "not confirmed" and don't use an age in the hook. Never guess a date.
- Every new startup needs its founders' names, roles and LinkedIn profile links. If a link is not in our chat, ask me for it before writing the brief. Never guess a profile link.
- If there is no new startup, write "New startup details: none".
- Never invent facts, numbers, quotes, companies or links.
- Mark a fact "checked" only if you opened the source. If there is no source, write "no source".
- If anything else is missing, write "not discussed".
- Keep the first line and the last two lines of the brief exactly as they are.
```
