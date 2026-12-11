import { useInitializeTheming } from "@walmart/ld-kit/theming";
import { A11yAnnouncementProvider, A11yDevAssertions } from "@walmart/ld-kit";
import Journal from "./pages/Journal";
import "@walmart/ld-kit/styles.css";

export default function App() {
  useInitializeTheming("Walmart", ["Walmart"] as const);
  return (
    <A11yAnnouncementProvider>
      <A11yDevAssertions />
      <Journal />
    </A11yAnnouncementProvider>
  );
}
