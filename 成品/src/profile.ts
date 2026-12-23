import {createContext,useContext} from 'react'
import {defaults} from './content'
export const ProfileContext=createContext(defaults('guest'))
export const useProfile=()=>useContext(ProfileContext)
