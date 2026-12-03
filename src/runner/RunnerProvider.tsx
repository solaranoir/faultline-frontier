import { createContext, useContext, type ReactNode } from "react";

import { runnerConfigFromEnv, type RunnerConfig } from "./config";

const defaultConfig = runnerConfigFromEnv();

const RunnerContext = createContext<RunnerConfig>(defaultConfig);

export function RunnerProvider({
  config = defaultConfig,
  children,
}: {
  config?: RunnerConfig;
  children: ReactNode;
}) {
  return (
    <RunnerContext.Provider value={config}>{children}</RunnerContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useRunner(): RunnerConfig {
  return useContext(RunnerContext);
}
