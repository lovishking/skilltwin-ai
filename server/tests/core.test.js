import test from 'node:test'
import assert from 'node:assert/strict'
import { sensitive, workflow } from '../validators.js'
import { scoreAttempt, currentTask } from '../services/training.js'
test('content review flags private keys and leaves ordinary text clear', () => {
  assert.deepEqual(sensitive('Review the weekly totals'), [])
  assert.ok(sensitive('-----BEGIN PRIVATE KEY-----').length)
})
test('workflow rejects dangling edges', () => {
  assert.equal(
    workflow.safeParse({
      title: 'Check',
      description: '',
      tools: [],
      prerequisites: [],
      steps: [
        {
          key: 'a',
          title: 'Run',
          instruction: 'Inspect',
          expected: 'Done',
          next: ['missing'],
        },
      ],
    }).success,
    false,
  )
})
test('assessment choices mix actions without sending the answer key', () => {
  const a = {
    _id: '42',
    mode: 'assessment',
    cursor: 0,
    steps: [
      {
        key: 'a',
        title: 'Check',
        expected: 'Verified',
        instruction: 'Check items',
        choices: ['Delete'],
      },
    ],
  }
  const task = currentTask(a)
  assert.ok(task.choices.includes('Check'))
  assert.equal(task.guide, undefined)
  assert.equal(scoreAttempt([{ correct: true }, { correct: false }]), 50)
})
