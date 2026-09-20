import { authGuard } from './core/auth';
import { Register } from './pages/register/register';
import { Routes } from '@angular/router';

import { Login } from './pages/login/login';
import { Dashboard } from './pages/dashboard/dashboard';
import { Users } from './pages/users/users';
import { Groups } from './pages/groups/groups';
import { Channels } from './pages/channels/channels';

export const routes: Routes = [
  {path:'profile',loadComponent:()=>import('./pages/profile/profile').then(m=>m.Profile),canActivate:[authGuard]},
  {path:'audit',loadComponent:()=>import('./pages/audit/audit').then(m=>m.Audit),canActivate:[authGuard],data:{superAdmin:true}},
  { path: 'requests', loadComponent: () => import('./pages/requests/requests').then(m => m.Requests), canActivate: [authGuard] },
  { path: 'chat/:id', loadComponent: () => import('./pages/chat/chat').then(m => m.Chat), canActivate: [authGuard] },
  { path: 'register', component: Register },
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
    component: Dashboard, canActivate: [authGuard],
  },
  {
    path: 'users',
    component: Users, canActivate: [authGuard], data: { superAdmin: true },
  },
  {
    path: 'groups',
    component: Groups, canActivate: [authGuard],
  },
  {
    path: 'channels',
    component: Channels, canActivate: [authGuard],
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];