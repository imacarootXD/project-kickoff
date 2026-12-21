import { queryOptions } from "@tanstack/react-query";
import {
  getProfileFn,
  getReportFn,
  getSessionFn,
  getTopicProgressFn,
  listSessionsFn,
  listTopicsFn,
} from "./sessions.functions";

export const sessionsQuery = (page = 1, finishedOnly = false) =>
  queryOptions({
    queryKey: ["sessions", page, finishedOnly],
    queryFn: () => listSessionsFn({ data: { page, finishedOnly } }),
  });
export const profileQuery = queryOptions({ queryKey: ["profile"], queryFn: () => getProfileFn() });
export const sessionQuery = (sessionId: string) =>
  queryOptions({
    queryKey: ["sessions", sessionId],
    queryFn: () => getSessionFn({ data: { sessionId } }),
    staleTime: 0,
  });
export const reportQuery = (sessionId: string) =>
  queryOptions({
    queryKey: ["sessions", sessionId, "report"],
    queryFn: () => getReportFn({ data: { sessionId } }),
  });
export const topicsQuery = queryOptions({
  queryKey: ["sessions", "topics"],
  queryFn: () => listTopicsFn(),
});
export const topicProgressQuery = (subjectKey: string, topicKey: string) =>
  queryOptions({
    queryKey: ["sessions", "topics", subjectKey, topicKey],
    queryFn: () => getTopicProgressFn({ data: { subjectKey, topicKey } }),
  });
