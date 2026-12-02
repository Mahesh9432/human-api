# Human API in 90 seconds

Start the application with `npm ci` and `npm run dev`. Open `/demo` and select **Reset demo** before the presentation. Keep the application visible while scenarios run.

| Time | Show | Say |
| --- | --- | --- |
| 0–12 s | Landing page and library example | “Search can tell us when a library opens. At exam time I need to know whether there is a free seat now.” |
| 12–25 s | Demo, **Library seats**, **Run scenario** | “Human API understands the question, confirms a public venue, and routes it to participating community members.” |
| 25–40 s | Network and incoming observations | “These three fictional reports arrive independently. Each carries an observation time. The routing view shows the work without revealing anyone’s location.” |
| 40–54 s | Library answer and confidence | “The demo estimates six to seven seats from three consistent observations. We can inspect what supports this high-confidence answer and when it becomes stale.” |
| 54–69 s | **Village water supply**, **Run scenario** | “Here the same workflow answers a village water-supply question in Marathi.” |
| 69–81 s | **Conflicting reports**, **Run scenario** | “When people disagree, they remain visible and confidence drops. The asker can request verification.” |
| 81–90 s | Privacy protection scenario | “Questions about public conditions help communities without tracking private individuals. This request is rejected before assignments are made.” |

Optional judge follow-up. Run **No response** to see the observation window close without an answer. Open **Explore the demo workspace** to inspect maps, availability, saved places, and community activity. The local mode contains fictional observations only.
