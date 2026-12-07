# 3-Minute Presentation Script (SSML)

```xml
<speak>

<!-- Slide 1: Title (15 sec) -->
Hello everyone.
Today I'll be talking about trust spillover between multiple AI agents in cooperative games.
The key question is: when you play a game with two different AIs, does your trust in one affect your trust in the other?
<break time="1s"/>

<!-- Slide 2: Context (25 sec) -->
Modern games increasingly feature multiple AI agents in different roles.
For example, in MOBAs, you might have AI teammates fighting alongside you AND an AI coach giving you strategic advice.
But most research on trust in human-AI teaming only looks at one human and one AI.
So we don't know: when multiple AIs with different roles coexist, how does trust propagate between them?
<break time="1s"/>

<!-- Slide 3: Cooperative Task - Overcooked (30 sec) -->
To investigate this, we used Overcooked, a cooperative cooking game.
The human player works with two AIs.
The Teammate AI, shown in pink, cooks alongside you in the kitchen. It directly affects your gameplay.
The Guide AI, shown in yellow, watches the game and provides text-based advice at the top of the screen, like "deliver the salad to the counter."
We manipulated each AI's quality — high or low — in a two-by-two within-subjects design with 23 participants.
<break time="1s"/>

<!-- Slide 4: Play Video (25 sec) -->
Here you can see actual gameplay.
The player on the left side controls the blue character, chopping and plating ingredients.
The Teammate AI on the right side is independently cooking — you can see it picking up ingredients and moving around.
And at the top, the Guide AI is displaying advice about what action to take next.
Each trial lasted 90 seconds, and participants completed all four conditions.
<break time="1s"/>

<!-- Slide 5: Findings (30 sec) -->
We found two main results.
First, trust spillover was asymmetric.
When the Teammate AI was competent, participants also trusted the Guide AI more — even though the Guide AI's accuracy hadn't changed.
But the reverse did NOT happen. The Guide AI's accuracy had zero effect on trust in the Teammate AI.
So trust flows one way: from the visible, action-oriented AI to the advisory AI.
Second, the mere presence of the Guide AI improved perceived operability and game scores, regardless of whether its advice was accurate or not.
This suggests that even an imperfect advisory AI can serve as a kind of cognitive support during gameplay.
<break time="1s"/>

<!-- Slide 6: Impact & Conclusion (15 sec) -->
To summarize, three takeaways for game designers.
First, the quality of the Teammate AI shapes trust in the entire system — so prioritize your execution AI.
Second, a Guide AI can facilitate gameplay just by being there.
And third, aligning the quality across AIs increases the sense of team cohesion.
That's all for my presentation. Thank you for listening.

</speak>
```
