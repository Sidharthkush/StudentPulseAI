import axios from "axios";
import { apiUrl } from "../config/env";
export const api = axios.create({ baseURL: apiUrl, timeout: 8000 });
