// Keep full-text filtering off the rendering thread.
self.onmessage = ({ data: { issues, projects, query } }) => {
  const names = new Map(projects.map((x) => [x.id, x.name]));
  const terms = query.toLowerCase().trim().split(/\s+/);
  const ids = issues
    .filter((i) => {
      const text = [
        "BL-" + i.id,
        i.title,
        i.description,
        i.assignee,
        names.get(i.project),
        i.status,
        i.priority,
        ...i.notes.map((n) => n.body),
      ]
        .join(" ")
        .toLowerCase();
      return terms.every((term) => text.includes(term));
    })
    .map((i) => i.id);
  self.postMessage(ids);
};
