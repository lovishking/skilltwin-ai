import { createHash } from 'node:crypto'
export function currentTask(a) {
  if (a.complete) return null
  const s = a.steps[a.cursor],
    alternatives = [
      ...s.choices,
      ...a.steps.filter((x) => x.key !== s.key).map((x) => x.title),
      'Skip the documented check',
    ]
  const choices = [...new Set([s.title, ...alternatives])].slice(0, 4)
  const hash = (x) =>
    createHash('sha256')
      .update(String(a._id) + s.key + x)
      .digest('hex')
  choices.sort((a, b) => hash(a).localeCompare(hash(b)))
  return {
    number: a.cursor + 1,
    total: a.steps.length,
    scenario: s.expected,
    choices,
    guide: a.mode === 'guided' ? s.instruction : undefined,
  }
}
export function attemptView(a) {
  return {
    id: a.id,
    workflow: a.workflow,
    mode: a.mode,
    revision: a.revision,
    complete: a.complete,
    task: currentTask(a),
    score: a.score,
    finishedAt: a.finishedAt,
    feedback: a.complete
      ? a.responses.map((r, i) => ({
          correct: r.correct,
          selected: r.selected,
          expected: a.steps[i].title,
          advice: r.correct
            ? a.steps[i].expected
            : a.steps[i].troubleshooting || a.steps[i].instruction,
        }))
      : undefined,
  }
}
export function scoreAttempt(answers) {
  return answers.length
    ? Math.round(
        (100 * answers.filter((a) => a.correct).length) / answers.length,
      )
    : 0
}
