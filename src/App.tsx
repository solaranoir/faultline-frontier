import { BrowserRouter } from "react-router-dom";
import { LearningRoutes } from "./components/learning/LearningRoutes";
import { ProgressProvider } from "./progress/ProgressProvider";
import { RunnerProvider } from "./runner/RunnerProvider";

function App() {
  return (
    <ProgressProvider>
      <RunnerProvider>
        <BrowserRouter>
          <LearningRoutes />
        </BrowserRouter>
      </RunnerProvider>
    </ProgressProvider>
  );
}

export default App;

