import {
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";

export const SOROBAN_TESTNET_DEPLOYMENT = {
  repo: "agentcloak",
  network: "Stellar Testnet",
  rpcUrl: "https://soroban-testnet.stellar.org",
  networkPassphrase: Networks.TESTNET,
  contractId: "CB4XEWJJH7FO2JMIXEM3BNDIVFXEZTJ5Z3AJRLEBTAXH6V4S3VDWXR6S",
  tokenAddress: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  wasmHashHex: "120c58aff3848dfb4ac8894e99d06a8dade7e26c9d4e29f45e04ae2bedcf1ecf",
  explorerUrl: "https://stellar.expert/explorer/testnet/contract/CB4XEWJJH7FO2JMIXEM3BNDIVFXEZTJ5Z3AJRLEBTAXH6V4S3VDWXR6S",
  verifiedTxs: {
  "createBatchTx": "ff6dd95d99b6c1fcbb4c52260c177e3869667d47292c9e097917563ccc39d4a2",
  "dispatchPaymentTx": "c15400eb9ceb599f434c898db0e40601a7f28822c311a9f54b45aebca485eb35",
  "verifyComplianceTx": "c78710fc16aebf659b7a9e447c4eb11a3536bb9483885957a78ffd9be9d22cc9"
},
} as const;

export class SorobanModuleClient {
  public readonly server: rpc.Server;
  public readonly contract: Contract;
  public readonly networkPassphrase: string;

  constructor(
    contractId: string = SOROBAN_TESTNET_DEPLOYMENT.contractId,
    rpcUrl: string = SOROBAN_TESTNET_DEPLOYMENT.rpcUrl,
    networkPassphrase: string = SOROBAN_TESTNET_DEPLOYMENT.networkPassphrase
  ) {
    this.server = new rpc.Server(rpcUrl);
    this.contract = new Contract(contractId);
    this.networkPassphrase = networkPassphrase;
  }

  public buildCallOperation(method: string, ...args: xdr.ScVal[]): xdr.Operation {
    return this.contract.call(method, ...args);
  }

  public async simulateRead<T = unknown>(
    callerPublicKey: string,
    method: string,
    ...args: xdr.ScVal[]
  ): Promise<T> {
    const account = await this.server.getAccount(callerPublicKey);
    const tx = new TransactionBuilder(account, {
      fee: "100000",
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(this.contract.call(method, ...args))
      .setTimeout(30)
      .build();

    const sim = await this.server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) {
      throw new Error(`Soroban simulation failed for ${method}: ${sim.error}`);
    }
    const retval = sim.result?.retval;
    return (retval ? scValToNative(retval) : undefined) as T;
  }

  public static address(addr: string): xdr.ScVal {
    return nativeToScVal(addr, { type: "address" });
  }
}
