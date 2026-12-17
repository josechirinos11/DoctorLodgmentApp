import React from 'react';
import FollowListScreen from '../../../src/modules/doctors/screens/FollowListScreen';

// A quién sigue un médico (F5.12). Deep link: doctorlodgment://medicos/<id>/siguiendo.
export default function SiguiendoScreen() {
  return <FollowListScreen lista="siguiendo" />;
}
