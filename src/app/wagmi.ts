import { createConfig, http } from "wagmi";
import { polygon } from "wagmi/chains";
import { mock } from "wagmi/connectors";

export const DEMO_ADDRESS = "0xLUC1DLY000000000000000000000000000DEM0" as const;

export const wagmiConfig = createConfig({
  chains: [polygon],
  connectors: [
    mock({
      accounts: ["0x1111111111111111111111111111111111111111"],
      features: { defaultConnected: false },
    }),
  ],
  transports: { [polygon.id]: http() },
});
