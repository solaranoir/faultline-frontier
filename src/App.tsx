import { BrowserRouter } from "react-router-dom";
import { LearningRoutes } from "./components/learning/LearningRoutes";
import { ProgressProvider } from "./progress/ProgressProvider";

function App() {
  return (
    <ProgressProvider>
      <BrowserRouter>
        <LearningRoutes />
      </BrowserRouter>
    </ProgressProvider>
  );
}

export default App;

