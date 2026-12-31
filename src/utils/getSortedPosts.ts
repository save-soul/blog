import postFilter from "./postFilter";
import type { BlogPost } from "./types";

const getSortedPosts = <T extends BlogPost>(posts: T[]): T[] => {
  // 复制后再排序：避免直接改动调用方传入的数组，产生隐式副作用
  return [...posts]
    .filter(postFilter)
    .sort(
      (a, b) =>
        Math.floor(
          new Date(b.data.modDatetime ?? b.data.pubDatetime).getTime() / 1000
        ) -
        Math.floor(
          new Date(a.data.modDatetime ?? a.data.pubDatetime).getTime() / 1000
        )
    );
};

export default getSortedPosts;
