import { BrowserRouter } from "react-router-dom";
import { LearningRoutes } from "./components/learning/LearningRoutes";
import { ProgressProvider } from "./progress/ProgressProvider";
import { RunnerProvider } from "./runner/RunnerProvider";
import { SyncProvider } from "./sync/SyncProvider";

function App() {
  return (
    <ProgressProvider>
      <SyncProvider>
        <RunnerProvider>
          <BrowserRouter>
            <LearningRoutes />
          </BrowserRouter>
        </RunnerProvider>
      </SyncProvider>
    </ProgressProvider>
  );
}

export default App;

