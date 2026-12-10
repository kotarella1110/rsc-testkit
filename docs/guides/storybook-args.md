# Reusing Storybook story args

Rendering Server Component stories with Storybook's `composeStories` is out of scope (that is what storybookjs/vitest-plugin-rsc does). The `args` of a story can be reused as props. Story `decorators` do not apply, so pass providers with `wrapper`.

```tsx
import { composeStories } from "@storybook/nextjs-vite";
import { renderServer } from "@rsc-testkit/react";
import * as stories from "./Greeting.stories";
import { Greeting } from "./Greeting" with { env: "react-server" };

const composed = composeStories(stories);

test("renders with the story args", async () => {
  await renderServer(<Greeting {...composed.Default.args} />, {
    wrapper: Providers,
  });
});
```

The story file is loaded on the test side, so the component modules it imports are evaluated on the test side too. Stories of components that import `server-only` cannot be loaded.
