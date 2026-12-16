const dependencyReleaseTemplate =
  '- Update dependency **${name}** from `${oldVersion}` to `${newVersion}`';

function fill(template, values) {
  return template.replace(/\$\{(\w+)\}/g, (_, key) =>
    values[key] == null ? '' : String(values[key])
  );
}

const getReleaseLine = async (changeset) => {
  const lines = changeset.summary.split('\n').map((line) => line.trimEnd());
  return lines.map((line) => `  ${line}`).join('\n');
};

const getDependencyReleaseLine = async (_changesets, dependenciesUpdated) => {
  if (!dependenciesUpdated || dependenciesUpdated.length === 0) {
    return '';
  }
  return dependenciesUpdated
    .map((dependency) => fill(dependencyReleaseTemplate, dependency))
    .join('\n');
};

module.exports = {
  getReleaseLine,
  getDependencyReleaseLine
};
