#=========================================================================#
# Rozpočet (MacGuyver) – HTTP: presmerovanie na HTTPS a výzvy Let's       #
# Encrypt. Zdroj: repozitár MacGuyver, deploy/hestia/macguyver.tpl        #
#=========================================================================#

upstream rozpocet_macguyver_http {
	server 127.0.0.1:3310 max_fails=1 fail_timeout=3s;
	server 127.0.0.1:3311 max_fails=1 fail_timeout=3s;
}

server {
	listen      %ip%:%proxy_port%;
	server_name %domain_idn% %alias_idn%;
	error_log   /var/log/%web_system%/domains/%domain%.error.log error;

	include %home%/%user%/conf/web/%domain%/nginx.forcessl.conf*;

	location ~ /\.(?!well-known\/) {
		deny all;
		return 404;
	}

	client_max_body_size 50M;
	charset utf-8;

	error_page 502 503 504 /udrzba.html;
	location = /udrzba.html {
		root %docroot%;
		internal;
		add_header Cache-Control "no-store" always;
	}

	location / {
		access_log /var/log/%web_system%/domains/%domain%.log combined;
		proxy_pass         http://rozpocet_macguyver_http;
		proxy_http_version 1.1;
		proxy_set_header   Host $host;
		proxy_set_header   X-Real-IP $remote_addr;
		proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
		proxy_set_header   X-Forwarded-Proto $scheme;
		proxy_buffering    off;
		proxy_read_timeout 300s;
	}

	location /error/ {
		alias %home%/%user%/web/%domain%/document_errors/;
	}

	include %home%/%user%/conf/web/%domain%/nginx.conf_*;
}
