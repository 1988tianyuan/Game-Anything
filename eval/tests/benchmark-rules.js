export const describe = () => ({ capability: 'choose a move', difficulties: ['easy', 'hard'] });
    export function create({ split, difficulty }) {
      let result = { status: 'playing', progress: 0 };
      return {
        observe: () => ({ splitTag: split, difficulty, progress: result.progress }),
        actions: () => result.status === 'playing' ? ['good', 'bad'] : [],
        step: (id) => { result = id === 'good' ? { status: 'won', progress: 1 } : { status: 'lost', progress: 0 }; },
        verify: () => result,
      };
    }
