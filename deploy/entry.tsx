import React from 'react';
import {createRoot} from 'react-dom/client';
import Website from '../app/website';
import Dashboard from '../app/admin/workspace';
import Login from '../app/login/login-form';
createRoot(document.getElementById('root')!).render(location.pathname==='/login'?<Login/>:location.pathname==='/password'?<Login change/>:location.pathname==='/admin'?<Dashboard/>:<Website slug={location.pathname.slice(1)}/>);
