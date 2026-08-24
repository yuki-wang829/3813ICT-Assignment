import { Routes } from '@angular/router';

import { Login } from './pages/login/login';
import { Dashboard } from './pages/dashboard/dashboard';
import { Users } from './pages/users/users';
import { Groups } from './pages/groups/groups';
import { Channels } from './pages/channels/channels';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full',
  },
  {
    path: 'login',
    component: Login,
  },
  {
    path: 'dashboard',
    component: Dashboard,
  },
  {
    path: 'users',
    component: Users,
  },
  {
    path: 'groups',
    component: Groups,
  },
  {
    path: 'channels',
    component: Channels,
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];