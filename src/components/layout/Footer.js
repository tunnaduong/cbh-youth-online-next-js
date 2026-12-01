import React from "react";
import Link from "next/link";
import { IoLogoFacebook, IoLogoGithub } from "react-icons/io5";
import { FaDiscord } from "react-icons/fa";

export default function Footer() {
  return (
    <footer className="footer text-[#6B6B6B] dark:!text-white bg-white dark:!bg-[var(--main-white)] relative z-30 mt-4">
      <div className="bg-[#319527] shadow-md">
        {/* Menu */}
        <div className="container">
          <ul className="flex justify-start items-center py-4 text-white text-[14px] gap-6">
            <li className="hidden md:block">
              <Link href="/" prefetch={false}>Trang chủ</Link>
            </li>
            <li className="hidden md:block">
              <Link href="/help" prefetch={false}>Trợ giúp</Link>
            </li>
            <li className="hidden md:block">
              <Link href="/feedback" prefetch={false}>Góp ý &amp; Báo lỗi</Link>
            </li>
            <li>
              <Link href="/policy/terms" prefetch={false}>Điều khoản &amp; Quy định</Link>
            </li>
            <li>
              <Link href="/policy/privacy" prefetch={false}>Chính sách quyền riêng tư</Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="container pt-4">
        <div>
          <div
            className="w-[50%] absolute h-full mb-4 top-0 right-0 -z-10 footer-bg"
            style={{
              backgroundImage: 'url("/images/footer.jpg")',
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          ></div>
          <div className="fade-to-left" style={{ width: "50%" }} />
        </div>
        <div className="flex flex-wrap -mx-4">
          <div className="w-full md:w-1/4 px-4 mb-4 md:mb-0">
            <img
              src="/images/logo.png"
              alt="Diễn đàn học sinh Chuyên Biên Hoà logo"
              loading="lazy"
              decoding="async"
              className="w-[100px] mb-3"
            />
            <h2 className="font-bold">Diễn đàn học sinh Chuyên Biên Hòa</h2>
            <div className="flex items-center gap-2 mt-3 text-[20px]">
              <a
                href="https://facebook.com/cbhyouthonline"
                target="_blank"
                className="rounded-full h-[35px] w-[35px] flex justify-center items-center bg-[#3b5998] text-white"
              >
                <IoLogoFacebook color={"white"} />
              </a>
              <a
                href="https://discord.chuyenbienhoa.com"
                target="_blank"
                className="rounded-full h-[35px] w-[35px] flex justify-center items-center bg-[#7289da] text-white"
              >
                <FaDiscord color={"white"} />
              </a>
              <a
                href="https://github.com/tunnaduong/cbh-youth-online-next-js"
                target="_blank"
                className="rounded-full h-[35px] w-[35px] flex justify-center items-center bg-black text-white"
              >
                <IoLogoGithub color={"white"} />
              </a>
            </div>
            <p className="text-[13px] mt-5">
              Trang web hoạt động phi lợi nhuận
              <br />
              <em>(không thuộc quản lý của nhà trường)</em>
            </p>
          </div>
          <div className="w-1/2 md:w-1/4 px-4 mb-4 md:mb-0">
            <h3 className="font-bold text-[16px]">Chuyên mục nổi bật</h3>
            <ul className="list-none mt-3 flex flex-col gap-2">
              <li>
                <Link href="/forum/hoc-tap" prefetch={false} className="hover:text-[#319527]">
                  Góc học tập
                </Link>
              </li>
              <li>
                <Link
                  href="/forum/hoat-dong-ngoai-khoa/cau-lac-bo"
                  prefetch={false}
                  className="hover:text-[#319527]"
                >
                  Câu lạc bộ
                </Link>
              </li>
              <li>
                <Link
                  href="/forum/hoat-dong-ngoai-khoa"
                  prefetch={false}
                  className="hover:text-[#319527]"
                >
                  Hoạt động
                </Link>
              </li>
              <li>
                <Link
                  href="/forum/giai-tri-xa-hoi"
                  prefetch={false}
                  className="hover:text-[#319527]"
                >
                  Giải trí
                </Link>
              </li>
              <li>
                <Link
                  href="/explore/study-materials"
                  prefetch={false}
                  className="hover:text-[#319527]"
                >
                  Tài liệu ôn thi
                </Link>
              </li>
            </ul>
          </div>
          <div className="w-1/2 md:w-1/4 px-4 mb-4 md:mb-0">
            <h3 className="font-bold text-[16px]">Chính sách</h3>
            <ul className="list-none mt-3 flex flex-col gap-2">
              <li>
                <Link
                  href="/policy/forum-rules"
                  prefetch={false}
                  className="hover:text-[#319527]"
                >
                  Nội quy diễn đàn
                </Link>
              </li>
              <li>
                <Link href="/policy/privacy" prefetch={false} className="hover:text-[#319527]">
                  Chính sách bảo mật
                </Link>
              </li>
              <li>
                <Link href="/policy/terms" prefetch={false} className="hover:text-[#319527]">
                  Điều khoản sử dụng
                </Link>
              </li>
            </ul>
          </div>
          <div className="w-full md:w-1/4 px-4">
            <h3 className="font-bold text-[16px]">Liên hệ &amp; Hỗ trợ</h3>
            <ul className="list-none mt-3 flex flex-col gap-2">
              <li>
                Email:{" "}
                <a
                  href="mailto:hotro@chuyenbienhoa.com"
                  className="hover:text-[#319527]"
                >
                  hotro@chuyenbienhoa.com
                </a>
              </li>
              <li>
                Hotline:{" "}
                <a href="tel:+84707006421" className="hover:text-[#319527]">
                  (+84) 7070 064 21
                </a>
              </li>
              <li>
                Fanpage:{" "}
                <a
                  href="https://facebook.com/cbhyouthonline"
                  target="_blank"
                  className="hover:text-[#319527]"
                >
                  @CBHYouthOnline
                </a>
              </li>
              <li className="mt-3 flex gap-2">
                <a
                  href="https://apps.apple.com/vn/app/cbh-online-chuy%C3%AAn-bi%C3%AAn-h%C3%B2a/id6746458139?l=vi"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <img
                    src="/images/appstore.png"
                    alt="App Store"
                    loading="lazy"
                    decoding="async"
                    className="h-10 inline"
                  />
                </a>
                <a
                  href="https://play.google.com/store/apps/details?id=com.fatties.youth"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <img
                    src="/images/googleplay.png"
                    alt="Google Play"
                    loading="lazy"
                    decoding="async"
                    className="h-10 inline"
                  />
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="flex flex-wrap -mx-4 text-[12px] py-4">
          <div className="w-full px-4 text-center">
            <p>
              © 2020-{new Date().getFullYear()}{" "}
              <a href="https://fatties.vercel.app">
                Công ty TNHH Giải pháp Giáo dục Fatties Software
              </a>{" "}
              - Được phát triển bởi học sinh, dành cho học sinh.
              <br />
              Website đang trong quá trình hoàn thiện kỹ thuật và thực hiện thủ
              tục xin cấp Giấy phép thiết lập Mạng xã hội theo quy định của pháp
              luật.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
