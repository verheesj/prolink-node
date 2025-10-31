// Very small trigger engine: rules are (when) => boolean and (do) => void

export class TriggerEngine {
  constructor() {
    this.rules = new Set();
  }

  addTrigger(rule) {
    // rule: { name?: string, when: (evt) => boolean, do: (evt) => void, once?: boolean }
    this.rules.add(rule);
    return () => this.rules.delete(rule);
  }

  clear() { this.rules.clear(); }

  handle(evt) {
    for (const rule of Array.from(this.rules)) {
      try {
        if (rule.when(evt)) {
          rule.do(evt);
          if (rule.once) this.rules.delete(rule);
        }
      } catch (_) {
        // swallow rule exceptions to not break pipeline
      }
    }
  }
}

// Helpers
export function onEveryBeat(action) {
  return {
    name: 'onEveryBeat',
    when: (evt) => evt.type === 'beat',
    do: (evt) => action(evt)
  };
}

export function onNthBeat(n, action) {
  let count = 0;
  return {
    name: `on${n}thBeat`,
    when: (evt) => evt.type === 'beat' && (++count % n) === 0,
    do: (evt) => action(evt)
  };
}


