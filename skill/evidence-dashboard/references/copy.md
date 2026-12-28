# Copy

Words in an evidence dashboard do one job: make a value understandable to someone who did not build the system.

## The four dictionaries
Write these as data, next to the fixtures, before styling. Every entry is one sentence, plain words, present tense.

| Dictionary | Key | Answers | Example |
|---|---|---|---|
| Columns | column key | What is in this column and why it matters | "Total: food, minus coupon, plus delivery fee and tax." |
| Statuses | status code | Where the item is and what happens next | "Read by a model: the note was turned into facts; nobody has checked them yet." |
| Events | event type | What just happened, who did it | "A staff member called the customer and allowed cash." |
| Writers | writer key | What this source writes | "Payment service: reserves, takes and releases money." |

Add a fifth for fixtures: one sentence per synthetic row saying what it demonstrates.

## Rules
- Name things the way the audience does ("order", "ticket"), not the way the code does. Show the code too, smaller, for engineers.
- Active voice, concrete verbs: "Outbox written first, then accepted" not "Delivery processing completed".
- Say what happens next for every non-final status.
- An action keeps its name through the flow: the button "Replay" and the status "Replaying".
- Empty states direct: "Waiting for the first event. Press Play." Errors say what and how to fix, without apology.
- No hype, no "seamless", no "powerful".

## Honesty wording
- Synthetic data: "Synthetic data. No real people or orders." in the header area, not only the footer.
- Model output: "Model judgment: not reviewed" on the row; "verified" only when a person compared both sides.
- Undecided policy: "If the working default holds, the order is remade" rather than "the order is remade".
- Missing data: "Date not stated" rather than a blank or a guess.

## Headline and lead
The headline is the claim in under ten words. The lead paragraph says who writes the record, what the reader will see, and what proves it. No accent word in a different style.
