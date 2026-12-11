import { BrowserRouter } from "react-router-dom";
import { LearningRoutes } from "./components/learning/LearningRoutes";
import { ProgressProvider } from "./progress/ProgressProvider";
import { RunnerProvider } from "./runner/RunnerProvider";
import { SyncProvider } from "./sync/SyncProvider";
import { ThemeProvider } from "./theme/ThemeProvider";

function App() {
  return (
    <ThemeProvider>
      <ProgressProvider>
        <SyncProvider>
          <RunnerProvider>
            <BrowserRouter>
              <LearningRoutes />
            </BrowserRouter>
          </RunnerProvider>
        </SyncProvider>
      </ProgressProvider>
    </ThemeProvider>
  );
}

export default App;
