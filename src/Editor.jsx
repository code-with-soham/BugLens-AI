import { DraftCheck } from "./Discover";
import { Evidence } from "./Evidence";
import React, { useEffect, useRef, useState } from "react";
import { X, Trash2, ExternalLink } from "lucide-react";
import { colors, statuses, priorities } from "./model";
export function Modal({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <div className="flex">
          <h3>{title}</h3>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export default function Editor({
  onTriage,
  team,
  admin,
  edit,
  issues,
  user,
  projects,
  save,
  close,
  busy,
  error,
}) {
  const { resource, item = {} } = edit;
  const [remove, confirm] = useState(false);
  const issue = resource === "issues",
    noun = issue ? "issue" : "project";
  const repo = projects.find((x) => x.id === item.project)?.repo;
  function submit(e) {
    e.preventDefault();
    save(
      resource,
      remove ? "DELETE" : item.id ? "PATCH" : "POST",
      item.id,
      Object.fromEntries(new FormData(e.target)),
      true,
    );
  }
  return (
    <Modal
      title={(remove ? "Delete " : item.id ? "Edit " : "New ") + noun}
      close={close}
    >
      <form onSubmit={submit}>
        <datalist id="teammates">
          {team?.members.map((m) => (
            <option key={m.key} value={m.name} />
          ))}
        </datalist>
        {remove ? (
          <p>Delete “{item.title || item.name}”? This cannot be undone.</p>
        ) : (
          <>
            {issue ? (
              <>
                <label>
                  Issue title
                  <input
                    autoFocus
                    required
                    name="title"
                    maxLength="110"
                    defaultValue={item.title}
                    placeholder="What went wrong?"
                  />
                </label>
                <label>
                  Project
                  <select name="project" defaultValue={item.project}>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="pair">
                  <label>
                    Priority
                    <select
                      name="priority"
                      defaultValue={item.priority || "Medium"}
                    >
                      {priorities.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Status
                    <select name="status" defaultValue={item.status}>
                      {statuses.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="pair">
                  <label>
                    Assignee
                    {team ? (
                      <select
                        name="assigneeId"
                        defaultValue={
                          item.assigneeId ??
                          team.members.find((m) => m.name === item.assignee)
                            ?.key ??
                          ""
                        }
                      >
                        <option value="">Unassigned</option>
                        {team.members.map((m) => (
                          <option key={m.key} value={m.key}>
                            {m.name}
                            {m.key === team.me ? " (you)" : ""} ·{" "}
                            {m.key.slice(0, 6)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        name="assignee"
                        list="teammates"
                        placeholder="Unassigned"
                        maxLength="60"
                        defaultValue={item.assignee}
                      />
                    )}
                  </label>
                  <label>
                    Due date
                    <input name="due" type="date" defaultValue={item.due} />
                  </label>
                </div>
              </>
            ) : (
              <>
                <label>
                  Project name
                  <input
                    autoFocus
                    name="name"
                    required
                    maxLength="60"
                    defaultValue={item.name}
                    placeholder="e.g. Orbit Store"
                  />
                </label>
                <div
                  className="palette"
                  role="group"
                  aria-label="Project color"
                >
                  {colors.map((c, i) => (
                    <input
                      type="radio"
                      key={c}
                      aria-label={"Color " + (i + 1)}
                      style={{ background: c }}
                      name="color"
                      value={c}
                      defaultChecked={(item.color || colors[0]) === c}
                    />
                  ))}
                </div>
                <label>
                  GitHub repository (optional)
                  <input
                    name="repo"
                    maxLength="2048"
                    defaultValue={item.repo}
                    placeholder="https://github.com/owner/repository or owner/repository"
                  />
                </label>
              </>
            )}
            <label>
              Description
              <textarea
                name="description"
                maxLength={issue ? 2000 : 500}
                defaultValue={item.description}
                placeholder={
                  issue
                    ? "Steps, observed behavior and expected result"
                    : "What are you tracking?"
                }
              />
            </label>
            {issue && <DraftCheck {...{ issues, user, item }} />}
            {issue && item.id && (
              <>
                <button
                  disabled={busy}
                  className="outline"
                  type="button"
                  onClick={(e) => {
                    const form = e.currentTarget.form;
                    if (
                      [...form.elements].some(
                        (el) =>
                          el.name &&
                          (el.tagName === "SELECT"
                            ? [...el.options].some(
                                (o) => o.selected !== o.defaultSelected,
                              )
                            : el.value !== el.defaultValue),
                      ) &&
                      !window.confirm(
                        "Discard unsaved edits and open the saved issue in AI triage?",
                      )
                    )
                      return;
                    onTriage(item.id);
                  }}
                >
                  {item.report ? "View developer report" : "Open AI triage"} ↗
                </button>
                {item.evidence && <Evidence file={item.evidence} />}
                {item.github && (
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={
                      "https://github.com/" +
                      item.github.repo +
                      "/issues/" +
                      item.github.number
                    }
                  >
                    GitHub #{item.github.number} ↗
                  </a>
                )}
                {item.notes.map((n, i) => (
                  <p className="note" key={i}>
                    {n.body}
                    <small>
                      {n.actor && n.actor + " · "}
                      {new Date(n.at).toLocaleString()}
                    </small>
                  </p>
                ))}
                <label>
                  Add a note
                  <input
                    name="note"
                    maxLength="500"
                    placeholder="Progress or verification result"
                  />
                </label>
                {repo && !item.github && (
                  <a
                    className="draft"
                    target="_blank"
                    rel="noreferrer"
                    href={
                      "https://github.com/" +
                      repo +
                      "/issues/new?" +
                      new URLSearchParams({
                        title: item.title,
                        body: item.description,
                      })
                    }
                  >
                    Open saved issue as GitHub draft <ExternalLink />
                  </a>
                )}
              </>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="flex end">
          {admin && item.id && !remove ? (
            <button
              className="danger"
              type="button"
              onClick={() => confirm(true)}
            >
              <Trash2 />
              Delete
            </button>
          ) : (
            <span />
          )}
          <button type="button" onClick={remove ? () => confirm(false) : close}>
            Cancel
          </button>
          <button className={remove ? "red" : "primary"} disabled={busy}>
            {remove
              ? "Confirm deletion"
              : item.id
                ? "Save changes"
                : "Create " + noun}
          </button>
        </div>
      </form>
    </Modal>
  );
}
