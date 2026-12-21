import type {Draft, Task} from './page';

const phases = [
  {
    title: 'Define what MyAaptha AI may do for each member',
    brief: 'Inventory every web and mobile action. Classify it as read, draft, confirm or manual only. Start with one agent in the current chat. Use strict function schemas and existing Spring services. Derive identity from the session and filter fields before model access.',
    acceptance: 'Publish a permission matrix and test each tool against unrelated accounts, blocked users, revoked membership and malicious content. Unknown tools fail closed. No raw database access, credentials or contact details reach the model.',
    questions: 'Who approves each tool and its data retention period? Resolve M12.5 before using real member data.',
    refs: ['M12.1','M12.2','M12.3','M12.5']
  },
  {
    title: 'Pilot birthday greetings in English and Telugu',
    brief: 'Ask who has a birthday in the next seven days. Use permitted calendar results in the member’s time zone. Show the source and draft a greeting for one selected person. Let the member edit it or discard it.',
    acceptance: 'Test date boundaries, identical names, hidden birthdays, no results and both languages. Never invent a date or send a message. Compare completion time and accepted drafts with the existing calendar flow.',
    questions: 'Which volunteers will evaluate tone and accuracy? Keep the pilot opt-in and read-only.',
    refs: ['M12.4','M12.5']
  },
  {
    title: 'Send a reviewed greeting exactly once',
    brief: 'Preview the recipient, channel and final text. Bind approval to that exact action and member with a short expiry. Recheck messaging permission at execution. Use an idempotency key and return a receipt.',
    acceptance: 'Cancel, edit, expiry, replay, a new block and lost connectivity must never produce an unauthorized or duplicate send. Invalidate approval after edits. Log outcome and action ID without message content.',
    questions: 'Can support disable sending independently of chat? Require a passing pilot before enabling writes.',
    refs: ['M12.2','M12.6']
  },
  {
    title: 'Extend the agent to introductions, family and sharing',
    brief: 'Release one workflow at a time. Find discoverable mutual connections and draft an introduction. Then suggest tree corrections, draft memories and preview circle or feed audiences. Keep private diary entries out of shared drafts by default.',
    acceptance: 'Test both parties’ discovery preferences, pending requests, blocks and removed circle members. No private phone or email. Require confirmation for every invitation, tree change, upload and post. Never infer marriage from parenthood.',
    questions: 'Which workflow saves members the most time after greetings?',
    refs: ['M12.2','M12.3']
  },
  {
    title: 'Offer personal guidance with separate consent by topic',
    brief: 'Start with education and career plans, profile suggestions and family conversations. Offer general health and budgeting guidance separately. Keep sensitive records disconnected by default and require explicit, revocable scope for each approved source.',
    acceptance: 'Verify revocation and deletion. No cross-topic recall without permission. Escalate high-risk situations to qualified help. Keep diagnosis, prescriptions, transactions, emergency access, credentials and admin operations outside member tools.',
    questions: 'Who reviews sensitive advice and approves each locale before release?',
    refs: ['M12.3','M12.5']
  },
  {
    title: 'Validate voice, opt-in reminders and phased rollout',
    brief: 'Share the same permissions across web and mobile. Show editable voice transcripts. Let members set reminder frequency, quiet hours and stop controls. Measure task completion, p95 latency and cost per successful task by workflow.',
    acceptance: 'Run multilingual regression and load tests before each expansion. Exercise provider outage, quotas, cancellation and rollback. Stop on any unauthorized disclosure or action. Keep manual flows available. Verify opt-out cancels queued reminders.',
    questions: 'Agree on budget and latency limits. Expand from volunteers to 1%, 10% and then all eligible members only after each gate passes.',
    refs: ['M12.4','M12.5','M12.6','M15.5']
  }
];

export default function AgentRoadmap({tasks, disabled, edit, review}: {
  tasks: Task[];
  disabled: boolean;
  edit: (task: Task) => void;
  review: (draft: Draft) => void;
}) {
  const byKey = new Map(tasks.map(t => [t.key,t]));
  return <details className="launch-baseline" id="agent-roadmap">
    <summary>MyAaptha AI agent roadmap · 6 proposals</summary>
    <p>Keep the app for browsing, editing and approvals. Add one well-wisher agent for tasks that span screens. Start with a birthday greeting and measure whether it helps before expanding.</p>
    <p>Review opens a draft. Only “Add task” saves it. Check related work first. Finish or close any open editor to switch tasks.</p>
    {phases.map(({refs,...scope},index) => {
      const originalIdea = 'MyAaptha agent roadmap — ' + scope.title;
      const existing = tasks.find(t => t.originalIdea === originalIdea || t.title.trim().toLowerCase() === scope.title.toLowerCase());
      const related = refs.flatMap(key => byKey.get(key) ?? []);
      return <details key={scope.title}>
        <summary>{index+1}. {scope.title} · {existing ? existing.key+' '+existing.status : 'Suggested'}</summary>
        <p>{scope.brief}</p>
        <p><strong>Release gate</strong> · {scope.acceptance}</p>
        <p>{scope.questions}</p>
        {related.map(t => <p key={t.key}>Related · <button disabled={disabled} onClick={()=>edit(t)}>{t.key} · {t.title} ({t.status})</button></p>)}
        <p><button disabled={disabled} onClick={()=>existing ? edit(existing) : review({
          ...scope, originalIdea, moduleKey:'M12', status:'BACKLOG', owner:'', version:0,
          priority:index===0?'HIGH':'NORMAL', recommendations:'Review related work before implementation — '+refs.join(', ')
        })}>{existing ? 'Open '+existing.key : 'Review draft'}</button></p>
      </details>;
    })}
    <p>Implementation guides · <a href="https://developers.openai.com/api/docs/guides/function-calling">Tool calling</a> · <a href="https://developers.openai.com/api/docs/guides/agent-builder-safety">Safety</a> · <a href="https://developers.openai.com/api/docs/guides/agent-evals">Evaluations</a></p>
  </details>;
}
