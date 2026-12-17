import { createAccount, generatePrivateKey } from "genlayer-js";
import {
  client,
  read,
  createClient,
  studionet,
  chainHex,
  rpc,
  explorer,
  studioFees,
  fundDemo,
  leaderReceipt,
} from "./chain";
import { address } from "./deployment.json";

export const $ = (id) => document.getElementById(id);
export const short = (a) => a.slice(0, 6) + "…" + a.slice(-4);
export const query = (fn, ...args) => read(address, fn, args);
export const inspect = async (key) => JSON.parse(await query("inspect", key));
export let user = "";
const providers = new Map(),
  guests = [],
  storage = address + "-pending";
let selected,
  busy = false;
const dialog = document.createElement("dialog");
dialog.innerHTML =
  '<button id="dismiss">Close ×</button><h2>Choose a signer</h2><section id="installed"></section><p>Test wallets sign real Studionet transactions. Keys disappear on reload. Never send real funds.</p><button id="a">Test wallet A</button> <button id="b">Test wallet B</button><p id="err"></p>';
document.body.append(dialog);
$("dismiss").onclick = () => dialog.close();
window.addEventListener("eip6963:announceProvider", (e) =>
  providers.set(e.detail.provider, e.detail.info.name),
);
window.dispatchEvent(new Event("eip6963:requestProvider"));
function setSigner(w) {
  selected = w;
  user = w?.address || "";
  $("wallet").textContent = user
    ? w.label + " " + short(user)
    : "Connect wallet";
  window.dispatchEvent(new Event("signer"));
}
function choose(w) {
  setSigner(w);
  dialog.close();
}
for (const [i, id] of ["a", "b"].entries())
  $(id).onclick = () => {
    const account = (guests[i] ??= createAccount(generatePrivateKey()));
    choose({ account, address: account.address, label: id.toUpperCase() });
  };
$("wallet").onclick = () => {
  $("installed").replaceChildren();
  for (const p of [
    ...(window.ethereum?.providers || [window.ethereum]),
    window.okxwallet,
    window.coinbaseWalletExtension,
  ]) {
    if (
      p?.request &&
      !providers.has(p) &&
      !(p === window.ethereum && providers.size)
    )
      providers.set(p, "Browser wallet");
  }
  for (const [provider, name] of providers) {
    const btn = document.createElement("button");
    btn.textContent = name;
    btn.onclick = async () => {
      try {
        const [address] = await provider.request({
          method: "eth_requestAccounts",
        });
        if (!address) throw Error("No account selected");
        choose({ provider, address, label: "" });
        const reset = () => {
          if (selected?.provider === provider) setSigner(null);
        };
        provider.on?.("accountsChanged", reset);
        provider.on?.("disconnect", reset);
      } catch (e) {
        $("err").textContent = e.message;
      }
    };
    $("installed").append(btn);
  }
  dialog.showModal();
};
$("contract").href = explorer + "/address/" + address;
export function notice(message, hash) {
  $("status").textContent = message;
  if (hash) {
    const a = document.createElement("a");
    a.href = explorer + "/tx/" + hash;
    a.target = "_blank";
    a.textContent = " ↗︎ " + short(hash);
    $("status").append(a);
  }
}
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
async function follow(entry, update) {
  const { hash, fn, actor, args } = entry;
  for (let i = 0; i < 180; i++) {
    let tx;
    try {
      tx = await client.getTransaction({ hash });
    } catch {
      notice("RPC interrupted · retrying", hash);
      await delay(4000);
      continue;
    }
    const phase = tx.statusName || tx.status;
    notice(phase + " · waiting for finality", hash);
    if (phase === "FINALIZED") {
      const votes = Object.values(tx.consensus_data?.votes || {});
      if (votes.filter((v) => v === "agree").length <= votes.length / 2)
        throw Error("No verified majority. Inspect the receipt and resume.");
      const r = leaderReceipt(tx);
      if (r?.execution_result !== "SUCCESS") {
        localStorage.removeItem(storage);
        throw Error(
          "Finalized · " +
            (r?.result?.payload?.match?.(/([A-Z_]{5,})/)?.[1] ||
              r?.genvm_result?.stderr?.match(/ValueError: (\w+)/)?.[1] ||
              "execution rejected"),
        );
      }
      const result = r.result?.payload?.readable ?? r.result?.readable;
      notice("Finalized · reading contract", hash);
      await update({ actor, args, fn, result, hash });
      localStorage.removeItem(storage);
      notice("FINALIZED · SUCCESS · majority agreed", hash);
      return;
    }
    if (["CANCELED", "LEADER_TIMEOUT", "VALIDATORS_TIMEOUT"].includes(phase)) {
      localStorage.removeItem(storage);
      throw Error(phase);
    }
    await delay(3500);
  }
  throw Error("Still pending. Resume to check again.");
}
export function writer(update) {
  const run = async (fn, args) => {
    if (busy) return;
    let entry = JSON.parse(localStorage.getItem(storage) || "null");
    if (!entry && !user) {
      $("wallet").click();
      return;
    }
    busy = true;
    $("wallet").disabled = true;
    document.body.classList.add("working");
    try {
      if (!entry) {
        const { provider, account, address: actor } = selected;
        notice("Checking Stable Studionet…");
        if ((await client.request({ method: "eth_chainId" })) !== chainHex)
          throw Error("Wrong RPC");
        if (provider) {
          if (
            (await provider.request({ method: "eth_chainId" })) !== chainHex
          ) {
            try {
              await provider.request({
                method: "wallet_switchEthereumChain",
                params: [{ chainId: chainHex }],
              });
            } catch (e) {
              if (e.code !== 4902) throw e;
              await provider.request({
                method: "wallet_addEthereumChain",
                params: [
                  {
                    chainId: chainHex,
                    chainName: "GenLayer Studionet",
                    rpcUrls: [rpc],
                    nativeCurrency: {
                      name: "GEN",
                      symbol: "GEN",
                      decimals: 18,
                    },
                  },
                ],
              });
            }
          }
        } else await fundDemo(actor);
        const fees = await studioFees(actor);
        const assertNetwork = async () => {
          if (
            user !== actor ||
            (await provider.request({ method: "eth_chainId" })) !== chainHex ||
            (
              await provider.request({ method: "eth_accounts" })
            )[0]?.toLowerCase() !== actor.toLowerCase()
          )
            throw Error("Check account and network");
        };
        if (provider) await assertNetwork();
        const guarded = provider && {
          request: async (req) => {
            if (
              ["eth_sendTransaction", "eth_signTransaction"].includes(
                req.method,
              )
            )
              await assertNetwork();
            return provider.request(req);
          },
        };
        const signer = createClient({
          chain: studionet,
          account: account || actor,
          provider: guarded,
        });
        notice("Signing · " + fn);
        const hash = await signer.writeContract({
          address,
          functionName: fn,
          args,
          fees,
          leaderOnly: false,
        });
        entry = { fn, args, actor, hash };
        localStorage.setItem(storage, JSON.stringify(entry));
        notice("Submitted", hash);
      }
      await follow(entry, update);
    } catch (e) {
      notice(
        e.code === 4001 ? "Signature declined" : e.message.slice(0, 150),
        entry?.hash,
      );
    } finally {
      busy = false;
      $("wallet").disabled = false;
      document.body.classList.remove("working");
      $("resume").hidden = !localStorage.getItem(storage);
    }
  };
  $("resume").onclick = () => run();
  if (localStorage.getItem(storage)) setTimeout(() => run(), 0);
  return run;
}
