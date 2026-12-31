import getSortedPosts from "./getSortedPosts";
import { slugifyAll } from "./slugify";
import type { BlogPost } from "./types";

const getPostsByTag = <T extends BlogPost>(posts: T[], tag: string) =>
  getSortedPosts(
    posts.filter(post => slugifyAll(post.data.tags).includes(tag))
  );

export default getPostsByTag;
