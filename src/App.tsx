import { BrowserRouter } from "react-router-dom";
import { LearningRoutes } from "./components/learning/LearningRoutes";
import { ProgressProvider } from "./progress/ProgressProvider";
import { RunnerProvider } from "./runner/RunnerProvider";
import { ThemeProvider } from "./theme/ThemeProvider";

function App() {
  return (
    <ThemeProvider>
      <ProgressProvider>
        <RunnerProvider>
          <BrowserRouter>
            <LearningRoutes />
          </BrowserRouter>
        </RunnerProvider>
      </ProgressProvider>
    </ThemeProvider>
  );
}

export default App;

