import type { Assignment, Classroom, ClassroomMember, Notification } from './model';

type MockActor = { id: string; name: string; role: 'TEACHER' | 'STUDENT' | 'SUPER_ADMIN' };
type Room = Classroom & { owner: string; members: (ClassroomMember & { student: string })[] };
type Round = { id: string; text: string; options: { id: string; text: string }[] };
type Live = {
  id: string; pin: string; host: string; state: string; sequence: number; roundId: string | null;
  time: number; deadline: string | null; participants: { id: string; displayName: string; token: string; optionId?: string }[];
};
type Data = { rooms: Room[]; assignments: Assignment[]; live: Live[]; notifications?: (Notification & { recipient: string })[] };

const question: Round = { id: 'mock-round-question', text: 'Azərbaycanın paytaxtı hansıdır?',
  options: [{ id: 'baku', text: 'Bakı' }, { id: 'ganja', text: 'Gəncə' }] };
const mockQuiz = { id: 'mock-teacher-quiz', title: 'Canlı demoya hazırlıq', status: 'PUBLISHED', category: 'Coğrafiya', code: 'DEMOAZ01' };
const key = 'quizhub.v2.mock.operations';
const success = (data: unknown, status = 200) => status === 204 ? new Response(null, { status }) : Response.json({ data }, { status });
const fail = (status: number, code: string) => Response.json({ code }, { status });

function page<T>(list: T[], url: URL) {
  const pageNumber = Math.max(0, Number(url.searchParams.get('page') ?? 0));
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('size') ?? 20)));
  const totalPages = Math.ceil(list.length / pageSize);
  return { content: list.slice(pageNumber * pageSize, (pageNumber + 1) * pageSize), totalElements: list.length, totalPages, pageNumber, pageSize, last: pageNumber + 1 >= totalPages };
}

export function operationMock(url: URL, method: string, input: Record<string, unknown>, actor: MockActor | null, token: string | undefined): Response | null {
  const parts = url.pathname.split('/').slice(1);
  const [root, id, group, leaf, action] = parts;
  const store = JSON.parse(localStorage.getItem(key) ?? '{"rooms":[],"assignments":[],"live":[]}') as Data;
  const save = () => localStorage.setItem(key, JSON.stringify(store));
  const teacher = actor?.role === 'TEACHER';
  const student = actor?.role === 'STUDENT';
  const mine = (room: Room) => room.members.find(member => member.student === actor?.id);
  const owns = (room: Room) => teacher && room.owner === actor?.id;
  const view = (room: Room): Classroom => ({
    id: room.id, name: room.name, description: room.description, status: room.status, joinPolicy: room.joinPolicy,
    inviteCode: owns(room) ? room.inviteCode : null, membership: mine(room)?.status ?? null,
  });
  if (url.pathname === '/quizzes' && teacher && method === 'GET') return success(page([mockQuiz], url));
  if (url.pathname === '/quizzes/' + mockQuiz.id + '/versions' && teacher) return success([
    { id: 'mock-previous', versionNumber: 1, status: 'SUPERSEDED', title: mockQuiz.title, revision: 0, publishedAt: new Date().toISOString() },
    { id: 'mock-version', versionNumber: 2, status: 'PUBLISHED', title: mockQuiz.title, revision: 0, publishedAt: new Date().toISOString() },
  ]);
  if (root === 'quizzes' && id === mockQuiz.id && teacher && method === 'GET') {
    if (group === 'option-distribution') return success([{ questionId: question.id, position: 1, text: question.text,
      presented: 5, blank: 1, options: question.options.map((option, i) => ({ ...option, selected: i === 0 ? 3 : 1 })) }]);
    if (group === 'insights') return success({ started: 6, completed: 5, learners: 3, guests: 2, pending: 0,
      averagePercent: url.searchParams.get('versionId') === 'mock-previous' ? 40 : 60, medianPercent: 60,
      passes: 3, passEligible: 5, partial: 0, blank: 1 });
    if (group === 'results') return success({ page: page([], url), summary: { completedAttempts: 5, bestScore: 1, averagePercent: 60 } });
    if (group === 'stats') return success({ distribution: { below50: 2, from50Below80: 0, atLeast80: 3 }, hardest: [] });
  }
  if (url.pathname === '/students/me/history-filters' && student) {
    const classrooms = store.rooms.filter(room => mine(room)?.status === 'ACTIVE');
    return success({ classrooms: classrooms.map(room => ({ id: room.id, title: room.name })),
      assignments: store.assignments.filter(item => item.status !== 'DRAFT' && classrooms.some(room => room.id === item.classroomId))
        .map(({ id, classroomId, title }) => ({ id, classroomId, title })) });
  }
  if (root === 'classrooms') {
    if (!teacher && !student) return fail(403, 'ACCESS_DENIED');
    if (!id && method === 'GET') return success(page(store.rooms.filter(room => owns(room) || mine(room)).map(view), url));
    if (!id && method === 'POST' && teacher) {
      const room: Room = { id: crypto.randomUUID(), owner: actor.id, name: String(input.name), description: String(input.description),
        joinPolicy: input.joinPolicy === 'APPROVAL' ? 'APPROVAL' : 'OPEN', status: 'ACTIVE',
        inviteCode: 'CL' + crypto.randomUUID().slice(0, 6).toUpperCase(), membership: null, members: [] };
      store.rooms.push(room); save(); return success(view(room), 201);
    }
    if (id === 'join' && method === 'POST' && student) {
      const room = store.rooms.find(value => value.inviteCode === input.code && value.status === 'ACTIVE');
      if (!room) return fail(404, 'NOT_FOUND');
      if (!mine(room)) room.members.push({ id: crypto.randomUUID(), alias: actor.name, student: actor.id, status: room.joinPolicy === 'APPROVAL' ? 'PENDING' : 'ACTIVE' });
      save(); return success(view(room));
    }
    const room = store.rooms.find(value => value.id === id);
    if (!room || (!owns(room) && !mine(room))) return fail(404, 'NOT_FOUND');
    if (!group && method === 'GET') return success(view(room));
    if (group === 'leave' && method === 'POST' && student) {
      const member = mine(room)!; member.status = 'LEFT'; save(); return success(null, 204);
    }
    if (group === 'invite-code' && leaf === 'rotate' && owns(room)) { room.inviteCode = 'CL' + crypto.randomUUID().slice(0, 6).toUpperCase(); save(); return success(view(room)); }
    if (group === 'archive' && owns(room)) { room.status = 'ARCHIVED'; save(); return success(view(room)); }
    if (group === 'members' && owns(room)) {
      if (method === 'GET') return success(page(room.members.map(({ id: mid, alias, status }) => ({ id: mid, alias, status })), url));
      const member = room.members.find(value => value.id === leaf);
      if (!member) return fail(404, 'NOT_FOUND');
      if (input.status !== 'ACTIVE' && input.status !== 'REMOVED') return fail(422, 'INVALID_STATUS');
      member.status = input.status; save(); return success({ id: member.id, alias: member.alias, status: member.status });
    }
    if (group === 'assignments') {
      if (method === 'GET') return success(page(store.assignments.filter(a => a.classroomId === id && (owns(room) || mine(room)?.status === 'ACTIVE' && a.status !== 'DRAFT')), url));
      if (owns(room) && method === 'POST') {
        const assignment = { ...input, id: crypto.randomUUID(), classroomId: id, status: 'DRAFT' } as Assignment;
        store.assignments.push(assignment); save(); return success(assignment, 201);
      }
    }
    if (group === 'gradebook' && owns(room)) {
      const assignments = store.assignments.filter(item => item.classroomId === id && item.status !== 'DRAFT').map(({ id: aid, title }) => ({ id: aid, title }));
      const students = room.members.filter(member => member.status === 'ACTIVE').map(({ id: mid, alias }) =>
        ({ id: mid, alias, grades: assignments.map(item => ({ assignmentId: item.id, state: 'MISSING', percent: null, attempts: 0, late: false })) }));
      return success({ assignments, students: page(students, url) });
    }
  }
  if (root === 'assignments') {
    const item = store.assignments.find(value => value.id === id);
    const room = store.rooms.find(value => value.id === item?.classroomId);
    if (!item || !room || !(owns(room) || mine(room)?.status === 'ACTIVE' && item.status !== 'DRAFT')) return fail(404, 'NOT_FOUND');
    if (!group) return success(item);
    const grade = { assignmentId: id, state: 'MISSING', percent: null, attempts: 0, late: false };
    if (group === 'my-result' && student) return success(leaf === 'details' ? { grade, policy: item.gradePolicy, submissions: [] } : grade);
    if (group === 'grades' && owns(room) && room.members.some(member => member.id === leaf)) {
      return success({ grade, policy: item.gradePolicy, submissions: [] });
    }
    if (group && method === 'POST' && owns(room)) {
      if (group === 'publish' && item.status === 'DRAFT') item.status = 'PUBLISHED';
      else if (group === 'close' && item.status === 'PUBLISHED') item.status = 'CLOSED';
      else if (group === 'archive' && item.status === 'CLOSED') item.status = 'ARCHIVED';
      else return fail(409, 'INVALID_STATE');
      save(); return success(item);
    }
  }
  if (root === 'live') {
    const session = store.live.find(value => id === 'join' ? value.pin === group : value.id === group);
    const display = (item: Live, host = false, participant?: Live['participants'][number]) => ({
      id: item.id, pin: item.pin, title: mockQuiz.title, state: item.state, sequence: item.sequence, deadline: item.deadline,
      roundId: item.roundId, serverTime: new Date().toISOString(), participantCount: item.participants.length,
      question: item.state === 'QUESTION_OPEN' ? { ...question, position: 1, selectedOptionId: null } : null,
      answered: Boolean(participant?.optionId), answerCount: host ? item.participants.filter(value => value.optionId).length : undefined, roster: host ? item.participants.map(({ id: pid, displayName }) => ({ id: pid, displayName })) : undefined,
      podium: ['ROUND_REVEALED', 'FINISHED'].includes(item.state) ? item.participants
        .map(value => ({ displayName: value.displayName, points: value.optionId === 'baku' ? 1 : 0 }))
        .sort((a, b) => b.points - a.points) : undefined,
    });
    if (id === 'sessions' && !group && teacher) {
      if (method === 'GET') return success(page(store.live.filter(value => value.host === actor.id).map(value => display(value, true)), url));
      const item: Live = { id: crypto.randomUUID(), pin: String(Math.floor(100000 + Math.random() * 899999)), host: actor.id,
        state: 'LOBBY', sequence: 0, roundId: null, time: Number(input.roundTimeSec), deadline: null, participants: [] };
      store.live.push(item); save(); return success(display(item, true), 201);
    }
    if (!session) return fail(404, 'NOT_FOUND');
    if (id === 'join') {
      if (method === 'GET') return success({ title: mockQuiz.title, state: session.state });
      if (session.state !== 'LOBBY') return fail(409, 'SESSION_STARTED');
      const item = { id: crypto.randomUUID(), displayName: String(input.displayName), token: crypto.randomUUID() };
      session.participants.push(item); session.sequence++; save();
      return success({ sessionId: session.id, participantId: item.id, participantToken: item.token }, 201);
    }
    const participant = session.participants.find(item => item.token === token);
    if (session.state === 'QUESTION_OPEN' && session.deadline && new Date(session.deadline).getTime() <= Date.now()) {
      session.state = 'QUESTION_CLOSED'; session.sequence++; save();
    }
    if (leaf === 'participant' || leaf === 'rounds' && parts[5] === 'answer') {
      if (!participant) return fail(401, 'INVALID_PARTICIPANT');
      if (leaf === 'participant') return success(display(session, false, participant));
      if (session.state !== 'QUESTION_OPEN' || action !== session.roundId) return fail(409, 'LIVE_ROUND_CLOSED');
      if (participant.optionId && participant.optionId !== input.optionId) return fail(409, 'ANSWER_LOCKED');
      participant.optionId = String(input.optionId); session.sequence++; save(); return success({ accepted: true, sequence: session.sequence });
    }
    if (!teacher || session.host !== actor.id) return fail(404, 'NOT_FOUND');
    if (leaf === 'host') return success(display(session, true));
    if (leaf === 'invitations' && method === 'POST' && session.state === 'LOBBY') {
      const room = store.rooms.find(value => value.id === input.classroomId && owns(value) && value.status === 'ACTIVE');
      if (!room) return fail(404, 'NOT_FOUND');
      const notifications = store.notifications ??= [];
      let invited = 0;
      for (const member of room.members) {
        if (member.status !== 'ACTIVE' || notifications.some(value => value.recipient === member.student && value.resourceId === session.id)) continue;
        notifications.push({ id: crypto.randomUUID(), recipient: member.student, type: 'LIVE_INVITE', resourceId: session.id,
          joinCode: session.pin, message: 'Canlı viktorinaya dəvət', createdAt: new Date().toISOString(), readAt: null });
        invited++;
      }
      save();
      return success({ invited });
    }
    if (method === 'DELETE' && leaf === 'participants' && session.state === 'LOBBY') {
      session.participants = session.participants.filter(item => item.id !== action); session.sequence++; save(); return success(null, 204);
    }
    if (input.sequence !== session.sequence) return fail(409, 'STALE_SEQUENCE');
    if (leaf === 'start' && session.state === 'LOBBY' && session.participants.length) {
      session.state = 'QUESTION_OPEN'; session.roundId = crypto.randomUUID(); session.deadline = new Date(Date.now() + session.time * 1000).toISOString();
    } else if (leaf === 'rounds' && parts[5] === 'close' && session.state === 'QUESTION_OPEN') session.state = 'QUESTION_CLOSED';
    else if (leaf === 'rounds' && parts[5] === 'reveal' && session.state === 'QUESTION_CLOSED') session.state = 'ROUND_REVEALED';
    else if (leaf === 'finish' && session.state === 'ROUND_REVEALED') session.state = 'FINISHED';
    else if (leaf === 'cancel' && !['FINISHED', 'CANCELLED'].includes(session.state)) session.state = 'CANCELLED';
    else return fail(409, 'INVALID_STATE');
    session.sequence++; save(); return success(display(session, true));
  }
  if (url.pathname === '/ai/capabilities' && teacher) return success({ configured: false, purposes: [] });
  if (root === 'notifications' && actor) {
    const notifications = (store.notifications ?? []).filter(value => value.recipient === actor.id);
    if (method === 'GET') return success({ unread: notifications.filter(value => !value.readAt).length, page: page(notifications, url) });
    if (method === 'PATCH' || method === 'POST') {
      notifications.filter(value => !id || id === 'read-all' || value.id === id).forEach(value => value.readAt ??= new Date().toISOString());
      save();
      return success(null, 204);
    }
  }
  return null;
}
