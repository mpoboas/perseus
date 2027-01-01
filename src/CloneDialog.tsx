import { useEffect, useId, useRef, useState } from "react";
import { Globe, TriangleAlert } from "lucide-react";
import { FolderField, hostLabel, hostSources, SourceRail } from "./AccountParts";
import {
  type ChosenFolder,
  type CloneOptions,
  type HostAccount,
  type OAuthKind,
  hostAccounts,
  listRemoteRepositories,
  type RemoteRepo,
} from "./ipc";
import { useT } from "./i18n";
import {
  type CloneForm,
  cloneOptions,
  EMPTY_CLONE_FORM,
  folderNameOf,
  validDay,
  validDepth,
  validFolderName,
} from "./lib/cloneOptions";
import { RepoSelect } from "./RepoSelect";
import { Button, Dialog, TextField } from "./ui";

interface Props {
  /** Clones the address into the chosen folder. */
  onCloneUrl: (url: string, options: CloneOptions, folder: ChosenFolder) => void;
  /** Clones a repository of the account (forking it first when asked) into the chosen folder. */
  onCloneHost: (host: string, repo: RemoteRepo, options: CloneOptions, folder: ChosenFolder) => void;
  onProfiles: () => void;
  onSignIn: (kind: OAuthKind) => void;
  onClose: () => void;
}

type Listing = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; repos: RemoteRepo[] };

/** Shallow clone and sparse checkout: a tick each, with their settings under it. */
function OptionFields({ form, onChange }: { form: CloneForm; onChange: (next: CloneForm) => void }) {
  const t = useT();
  const id = useId();
  const set = (part: Partial<CloneForm>) => onChange({ ...form, ...part });
  const byDepth = form.limit === "depth";
  return (
    <>
      <div className="field">
        <label htmlFor={`${id}-shallow`}>{t("clone.shallow")}</label>
        <input id={`${id}-shallow`} type="checkbox" checked={form.shallow} onChange={(e) => set({ shallow: e.target.checked })} />
      </div>
      {form.shallow && (
        <div className="sub-options">
          <TextField
            label={t("clone.branch")}
            className="short"
            value={form.branch}
            onChange={(e) => set({ branch: e.target.value })}
            placeholder={t("clone.branchPlaceholder")}
            autoComplete="off"
            spellCheck={false}
            hint={t("clone.branchHint")}
          />
          <div className="field">
            <span className="field-name" id={`${id}-limit`}>
              {t("clone.limitBy")}
            </span>
            <div className="radio-row" role="radiogroup" aria-labelledby={`${id}-limit`}>
              <label>
                <input type="radio" name={`${id}-limit`} checked={byDepth} onChange={() => set({ limit: "depth" })} /> {t("clone.byDepth")}
              </label>
              <label>
                <input type="radio" name={`${id}-limit`} checked={!byDepth} onChange={() => set({ limit: "since" })} /> {t("clone.byDate")}
              </label>
            </div>
          </div>
          {byDepth ? (
            <TextField
              key="depth"
              label={t("clone.depth")}
              className="short"
              inputMode="numeric"
              value={form.depth}
              onChange={(e) => set({ depth: e.target.value })}
              aria-invalid={!validDepth(form.depth)}
              hint={validDepth(form.depth) ? t("clone.depthHint") : <span className="field-error">{t("clone.depthError")}</span>}
            />
          ) : (
            <TextField
              key="since"
              label={t("clone.byDate")}
              className="short"
              value={form.since}
              onChange={(e) => set({ since: e.target.value })}
              placeholder="YYYY-MM-DD"
              autoComplete="off"
              aria-invalid={form.since !== "" && !validDay(form.since)}
              hint={
                form.since === "" || validDay(form.since) ? t("clone.sinceHint") : <span className="field-error">{t("clone.sinceError")}</span>
              }
            />
          )}
        </div>
      )}
      <div className="field">
        <label htmlFor={`${id}-sparse`}>{t("clone.sparse")}</label>
        <input id={`${id}-sparse`} type="checkbox" checked={form.sparse} onChange={(e) => set({ sparse: e.target.checked })} />
      </div>
      {form.sparse && (
        <div className="field top">
          <label htmlFor={`${id}-paths`}>{t("clone.paths")}</label>
          <textarea
            id={`${id}-paths`}
            className="textarea"
            rows={4}
            value={form.paths}
            onChange={(e) => set({ paths: e.target.value })}
            placeholder={"src/\ndocs/guide.md"}
            spellCheck={false}
          />
          <small>{t("clone.pathsHint")}</small>
        </div>
      )}
    </>
  );
}

/** Clone by address, or pick from the repositories of the signed-in GitHub or GitLab account. */
export function CloneDialog({ onCloneUrl, onCloneHost, onProfiles, onSignIn, onClose }: Props) {
  const t = useT();
  const [accounts, setAccounts] = useState<HostAccount[]>([]);
  const [source, setSource] = useState("url");
  const [folder, setFolder] = useState<ChosenFolder | null>(null);
  const [url, setUrl] = useState("");
  const [listings, setListings] = useState<Record<string, Listing>>({});
  const nameId = useId();
  const asked = useRef(new Set<string>());
  const [chosen, setChosen] = useState<RemoteRepo | null>(null);
  /** Empty means the name of the repository. */
  const [name, setName] = useState("");
  const [form, setForm] = useState(EMPTY_CLONE_FORM);

  useEffect(() => {
    hostAccounts().then(setAccounts, () => undefined);
  }, []);

  const account = accounts.find((a) => a.host === source) ?? null;

  // Each host's repositories are asked for once, the first time its tab is opened.
  useEffect(() => {
    if (!account || !account.signed_in || asked.current.has(account.host)) return;
    asked.current.add(account.host);
    const host = account.host;
    setListings((l) => ({ ...l, [host]: { state: "loading" } }));
    listRemoteRepositories(host).then(
      (repos) => setListings((l) => ({ ...l, [host]: { state: "ready", repos } })),
      (e) => setListings((l) => ({ ...l, [host]: { state: "error", message: String(e).replace(/^Error:\s*/, "") } })),
    );
  }, [account]);

  const listing = account ? listings[account.host] : undefined;

  const select = (id: string) => {
    setSource(id);
    setChosen(null);
    setName("");
  };

  const options = cloneOptions(form);
  const defaultName = source === "url" ? (url.trim() ? folderNameOf(url) : null) : (chosen?.name ?? null);
  const nameOk = name.trim() === "" || validFolderName(name);
  const ready = !!folder && !!options && defaultName !== null && nameOk;
  const submit = () => {
    if (!ready || !folder || !options) return;
    const how = name.trim() ? { ...options, name: name.trim() } : options;
    if (source === "url") onCloneUrl(url.trim(), how, folder);
    else if (chosen) onCloneHost(source, chosen, how, folder);
  };

  return (
    <Dialog
      title={t("clone.title")}
      width={820}
      onClose={onClose}
      onSubmit={submit}
    >
      <div className="source-layout">
        <SourceRail sources={[{ id: "url", label: t("clone.withUrl"), icon: Globe }, ...hostSources(accounts)]} active={source} onSelect={select} />
        <div className="source-main dialog-body">
          <h3 className="source-heading">{t("clone.heading")}</h3>
          <FolderField label={t("clone.where")} folder={folder} onChange={setFolder} />

          {source === "url" && (
            <TextField
              label="URL"
              data-autofocus=""
              autoComplete="off"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://github.com/owner/repo.git"
              spellCheck={false}
              hint={t("clone.urlHint")}
            />
          )}

          {account && !account.signed_in && (
            <div className="callout callout-warn" role="note">
              <TriangleAlert size={16} />
              <div>
                <p>{t("clone.signInFirst", { host: hostLabel(account.host) })}</p>
                {(account.host === "github.com" || account.host === "gitlab.com") && (
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() => onSignIn(account.host === "github.com" ? "github" : "gitlab")}
                  >
                    {t("clone.signIn")}
                  </Button>
                )}{" "}
                <Button type="button" size="sm" onClick={onProfiles}>
                  {t("clone.manage")}
                </Button>
              </div>
            </div>
          )}

          {account?.signed_in &&
            (listing?.state === "error" ? (
              <div className="callout callout-warn" role="alert">
                <TriangleAlert size={16} />
                <p>{listing.message}</p>
              </div>
            ) : (
              <RepoSelect
                key={account.host}
                label={t("clone.repository")}
                repos={listing?.state === "ready" ? listing.repos : null}
                chosen={chosen}
                onChoose={(repo) => {
                  setChosen(repo);
                  setName("");
                }}
              />
            ))}

          {defaultName !== null && folder && (
            <div className="field">
              <label htmlFor={nameId}>{t("clone.fullPath")}</label>
              <div className="full-path">
                <span title={folder.path}>{folder.path.replace(/[/\\]+$/, "")}</span>
                <span aria-hidden="true">{folder.path.includes("\\") ? "\\" : "/"}</span>
                <input
                  id={nameId}
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={defaultName}
                  aria-invalid={!nameOk}
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
              {!nameOk && <small className="field-error">{t("clone.fullPathError")}</small>}
            </div>
          )}

          {(!account || account.signed_in) && <OptionFields form={form} onChange={setForm} />}

          <div className="source-submit">
            <Button type="submit" className="btn-go" disabled={!ready}>
              {t("clone.run")}
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
