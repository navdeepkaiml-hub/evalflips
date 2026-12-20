// Synthetic support-ticket classifier. Neither outputs nor labels are customer data.
(function (root) {
  'use strict';
  function demo() {
    const scenarios = [
      // Group, prefix, kept, regressed, fixed, failed, illustrative input, wrong label
      ['Orders','ORD',29,1,7,3,'Can I change the quantity before my order ships?', 'Shipping'],
      ['Refunds','REF',13,5,1,1,'I returned the item last week. Where is my money?', 'Orders'],
      ['Account','ACC',20,1,2,2,'How do I update the email on my account?', 'Orders'],
      ['Shipping','SHP',13,0,0,2,'When will my package arrive?', 'Orders']
    ];
    const questions = {
      REF: ['Can you credit the card I used for the return?', 'How long does reimbursement take?',
        'My return was accepted but I still see the charge.', 'I sent both back and got money for only one.'],
      ORD: ['Can I add another item to my purchase?', 'I used the wrong size. Can I edit my order?',
        'Is it possible to split an order?', 'Can you cancel just the second item?', 'I need the invoice for my purchase.',
        'Can I combine my two orders?', 'I ordered twice by accident.'],
      ACC: ['Where can I change my display name?', 'How do I update my phone number?']
    };
    const base = ['id,passed,group,input,output'], candidate = [];
    for (const [group, code, kept, lost, fixed, missed, first, other] of scenarios) {
      const prompts = [first, ...(questions[code] || [])];
      for (let i = 0; i < kept + lost + fixed + missed; i++) {
        const id = code + '-' + String(i+1).padStart(3,'0');
        const a = i < lost || i >= lost + fixed + missed;
        const b = i >= lost && i < lost + fixed || i >= lost + fixed + missed;
        const input = prompts[i] || 'Synthetic ' + group.toLowerCase() + ' ticket ' + id;
        base.push([id, a, group, '"' + input.replaceAll('"','""') + '"', a ? group : other].join(','));
        candidate.push(JSON.stringify({id, passed:b, group, output:b ? group : other}));
      }
    }
    return [base.join('\n') + '\n', candidate.reverse().join('\n') + '\n'];
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = demo;
  else root.demoRuns = demo;
})(globalThis);
