import { endSession } from '../../lib/auth.js';

export function POST({ cookies, redirect }) {
    endSession(cookies);
    return redirect('/admin/login/', 303);
}
