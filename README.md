<p align="center">
  <img src="docs/heritage.svg" width="960" alt="BHASHA. Learn India, one language at a time.">
</p>

<p align="center">
  <a href="https://atharvtamboli.github.io/bhasha/"><strong>Open the live app</strong></a>
  · <a href="https://atharvtamboli.github.io/bhasha/audio-samples/">Audio samples</a>
  · <a href="docs/development.md">Run the full stack</a>
  · <a href="CHANGELOG.md">Changelog</a>
</p>

## Follow Bharat Yatra

BHASHA helps you learn spoken Tamil and Telugu through Hindi or English. Explore a route inspired by Indian cities, practise everyday phrases before answering a quiz, and revisit mastered words in Ghoomar.

1. [Open BHASHA](https://atharvtamboli.github.io/bhasha/) and choose **Start as a guest**.
2. Pick Tamil or Telugu and your learning mode.
3. Choose **Continue** to start your current lesson. Finish a leg to earn a stamp in your Bharat Passport.

| In the browser preview | In the full stack |
| --- | --- |
| Tamil and Telugu Survival courses, Kannada preview, lessons, quizzes, Ghoomar, local progress, and accessibility settings | FastAPI, PostgreSQL, Supabase sign-in and guest merge, content review, contributor audio, and media storage |

The Pages edition uses public seed content and saves progress in this browser. It opens directly on GitHub Pages without a server to start. Native review is pending for the seed phrases. Virasat, Mandli, and offline packs are marked **Coming later**.

## Build and contribute

The learner app is in `web/`, the service in `api/`, and the shared course data in `content/`. The Pages workflow exports the same public curriculum for the browser preview and publishes the static build. The full app is available through Docker Compose or separate local processes. [Development guide](docs/development.md) · [Content review](admin/README.md).

[Phase 1.5 report and manual checks](docs/phase-1.5-review.md)
