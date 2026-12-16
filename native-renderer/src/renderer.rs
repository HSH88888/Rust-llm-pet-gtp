use crate::terrain as t;
use bytemuck::{Pod,Zeroable};
use glam::{Mat4,Vec3};
use crate::lighting::Lighting;
use crate::legacy;
use crate::{perf,stream::{Worker,MAX_PENDING},society};
use std::{collections::{HashMap,HashSet},sync::Arc};
use wgpu::util::DeviceExt;
use winit::window::Window;

#[repr(C)]
#[derive(Clone,Copy,Pod,Zeroable)]
struct Uniform { view_proj:[[f32;4];4],light_view_proj:[[f32;4];4],eye:[f32;4],sun:[f32;4],sun_color:[f32;4],sky:[f32;4],params:[f32;4], display:[f32;4] }
struct GpuChunk { vertices:wgpu::Buffer, features:Option<(wgpu::Buffer,u32)>, trees:Vec<[f64;5]>, bytes:usize, low:f32, high:f32 }
pub struct Camera {pub x:f64,pub z:f64,pub yaw:f32,pub distance:f32,pub elevation:f32,pub hour:f32}
impl Default for Camera {fn default()->Self{Self{x:1024.,z:1024.,yaw:0.65,distance:100.,elevation:0.62,hour:15.5}}}
impl Camera {
    pub fn pan(&mut self,dx:f64,dz:f64){self.x=(self.x+dx).clamp(-t::LIMIT,t::LIMIT);self.z=(self.z+dz).clamp(-t::LIMIT,t::LIMIT);}
    pub fn zoom(&mut self,factor:f32){self.distance=(self.distance*factor).clamp(2.,620.);}
    fn pose(&self)->([f64;2],Vec3,Vec3){
        let o=t::origin(self.x,self.z);let r=t::relative(self.x,self.z,o);
        let target=Vec3::new(r[0],t::ground(self.x,self.z) as f32+2.,r[1]);
        let offset=Vec3::new(self.yaw.sin()*self.elevation.cos(),self.elevation.sin(),self.yaw.cos()*self.elevation.cos())*self.distance;
        let mut eye=target+offset;
        eye.y=eye.y.max(t::ground(o[0]+eye.x as f64,o[1]+eye.z as f64) as f32+3.);
        (o,eye,target)
    }
}
struct LegacyGpu {town:wgpu::Buffer,town_count:u32,pets:Vec<(wgpu::Buffer,u32)>,bounds:(Vec3,Vec3)}
pub struct Renderer {
    surface:wgpu::Surface<'static>, device:wgpu::Device,queue:wgpu::Queue,
    config:wgpu::SurfaceConfiguration, pipeline:wgpu::RenderPipeline,
    depth:wgpu::TextureView, uniform:wgpu::Buffer,bind:wgpu::BindGroup,
    shadow:wgpu::TextureView, shadow_pipeline:wgpu::RenderPipeline, shadow_bind:wgpu::BindGroup,
    hdr:wgpu::TextureView, tone_pipeline:wgpu::RenderPipeline, tone_layout:wgpu::BindGroupLayout, tone_bind:wgpu::BindGroup,
    instances:wgpu::Buffer,indices:[wgpu::Buffer;3],index_counts:[u32;3],trees:[wgpu::Buffer;2],tree_counts:[u32;2],robots:[wgpu::Buffer;society::COUNT],robot_counts:[u32;society::COUNT],
    chunks:HashMap<t::Key,GpuChunk>, desired:Vec<t::Key>, center:Option<t::Key>,
    worker:Worker,pending:HashMap<t::Key,u64>,epoch:u64,blocked:HashSet<t::Key>,geometry_bytes:usize,
    resolution:perf::Resolution,render_size:(u32,u32),pub stats:perf::Stats,
    legacy:Option<LegacyGpu>,pub legacy_visible:usize,
    clock:std::time::Instant,
    shuttle:wgpu::Buffer,shuttle_count:u32,
    carousel:wgpu::Buffer,carousel_count:u32,
    pub backend:wgpu::Backend,
}
const HDR:wgpu::TextureFormat=wgpu::TextureFormat::Rgba16Float;
const SHADOW:wgpu::TextureFormat=wgpu::TextureFormat::Depth32Float;
const SHADOW_SIZE:u32=2048;
fn target(device:&wgpu::Device,w:u32,h:u32,format:wgpu::TextureFormat,label:&str)->wgpu::TextureView{
    device.create_texture(&wgpu::TextureDescriptor{label:Some(label),size:wgpu::Extent3d{width:w,height:h,depth_or_array_layers:1},mip_level_count:1,sample_count:1,dimension:wgpu::TextureDimension::D2,format,usage:wgpu::TextureUsages::RENDER_ATTACHMENT|wgpu::TextureUsages::TEXTURE_BINDING,view_formats:&[]}).create_view(&Default::default())
}
fn tone_bind(device:&wgpu::Device,layout:&wgpu::BindGroupLayout,hdr:&wgpu::TextureView,uniform:&wgpu::Buffer)->wgpu::BindGroup{
    device.create_bind_group(&wgpu::BindGroupDescriptor{label:Some("HDR tone bind"),layout,entries:&[
        wgpu::BindGroupEntry{binding:0,resource:wgpu::BindingResource::TextureView(hdr)},
        wgpu::BindGroupEntry{binding:1,resource:uniform.as_entire_binding()}]})
}
const DEPTH:wgpu::TextureFormat=wgpu::TextureFormat::Depth24Plus;
const VERTEX_ATTR:[wgpu::VertexAttribute;3]=wgpu::vertex_attr_array![0=>Float32x3,1=>Float32x3,2=>Float32x3];
const INSTANCE_ATTR:[wgpu::VertexAttribute;2]=wgpu::vertex_attr_array![3=>Float32x4,4=>Float32x4];
fn depth(device:&wgpu::Device,w:u32,h:u32)->wgpu::TextureView {
    device.create_texture(&wgpu::TextureDescriptor{label:Some("depth"),size:wgpu::Extent3d{width:w,height:h,depth_or_array_layers:1},
      mip_level_count:1,sample_count:1,dimension:wgpu::TextureDimension::D2,format:DEPTH,
      usage:wgpu::TextureUsages::RENDER_ATTACHMENT,view_formats:&[]}).create_view(&Default::default())
}
impl Renderer{
    pub async fn new(window:Arc<Window>)->Result<Self,String>{
        let size=window.inner_size();
        let instance=wgpu::Instance::default();
        let surface=instance.create_surface(window).map_err(|e|e.to_string())?;
        let adapter=instance.request_adapter(&wgpu::RequestAdapterOptions{power_preference:wgpu::PowerPreference::HighPerformance,compatible_surface:Some(&surface),force_fallback_adapter:false}).await.ok_or("No compatible GPU adapter")?;
        let backend=adapter.get_info().backend;
        let (device,queue)=adapter.request_device(&wgpu::DeviceDescriptor{label:Some("GTP native GPU"),required_features:wgpu::Features::empty(),required_limits:wgpu::Limits::downlevel_defaults().using_resolution(adapter.limits())},None).await.map_err(|e|e.to_string())?;
        let caps=surface.get_capabilities(&adapter);
        let format=caps.formats.iter().copied().find(|f|f.is_srgb()).or_else(||caps.formats.first().copied()).ok_or("No surface formats")?;
        let config=wgpu::SurfaceConfiguration{usage:wgpu::TextureUsages::RENDER_ATTACHMENT,format,width:size.width.max(1),height:size.height.max(1),present_mode:wgpu::PresentMode::Fifo,alpha_mode:*caps.alpha_modes.first().ok_or("No alpha mode")?,view_formats:vec![],desired_maximum_frame_latency:2};
        surface.configure(&device,&config);
        let shader=device.create_shader_module(wgpu::ShaderModuleDescriptor{label:Some("terrain WGSL"),source:wgpu::ShaderSource::Wgsl(include_str!("terrain.wgsl").into())});
        let uniform=device.create_buffer(&wgpu::BufferDescriptor{label:Some("camera"),size:std::mem::size_of::<Uniform>() as u64,usage:wgpu::BufferUsages::UNIFORM|wgpu::BufferUsages::COPY_DST,mapped_at_creation:false});
        let shadow=target(&device,SHADOW_SIZE,SHADOW_SIZE,SHADOW,"sun shadow depth");
        let resolution=perf::Resolution::new(if cfg!(target_os="android"){0.75}else{1.});
        let render_size=perf::scaled(config.width,config.height,resolution.scale);
        let hdr=target(&device,render_size.0,render_size.1,HDR,"linear HDR scene");
        let uniform_entry=wgpu::BindGroupLayoutEntry{binding:0,visibility:wgpu::ShaderStages::VERTEX_FRAGMENT,ty:wgpu::BindingType::Buffer{ty:wgpu::BufferBindingType::Uniform,has_dynamic_offset:false,min_binding_size:None},count:None};
        let shadow_layout=device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor{label:Some("shadow camera layout"),entries:&[uniform_entry]});
        let shadow_bind=device.create_bind_group(&wgpu::BindGroupDescriptor{label:Some("shadow camera bind"),layout:&shadow_layout,entries:&[wgpu::BindGroupEntry{binding:0,resource:uniform.as_entire_binding()}]});
        let shadow_sampler=device.create_sampler(&wgpu::SamplerDescriptor{label:Some("PCF depth comparison"),address_mode_u:wgpu::AddressMode::ClampToEdge,address_mode_v:wgpu::AddressMode::ClampToEdge,compare:Some(wgpu::CompareFunction::LessEqual),..Default::default()});
        let layout=device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor{label:Some("PBR camera and shadow layout"),entries:&[
            uniform_entry,
            wgpu::BindGroupLayoutEntry{binding:1,visibility:wgpu::ShaderStages::FRAGMENT,ty:wgpu::BindingType::Texture{sample_type:wgpu::TextureSampleType::Depth,view_dimension:wgpu::TextureViewDimension::D2,multisampled:false},count:None},
            wgpu::BindGroupLayoutEntry{binding:2,visibility:wgpu::ShaderStages::FRAGMENT,ty:wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Comparison),count:None}]});
        let bind=device.create_bind_group(&wgpu::BindGroupDescriptor{label:Some("PBR camera and shadow bind"),layout:&layout,entries:&[
            wgpu::BindGroupEntry{binding:0,resource:uniform.as_entire_binding()},
            wgpu::BindGroupEntry{binding:1,resource:wgpu::BindingResource::TextureView(&shadow)},
            wgpu::BindGroupEntry{binding:2,resource:wgpu::BindingResource::Sampler(&shadow_sampler)}]});
        let buffers=[
            wgpu::VertexBufferLayout{array_stride:std::mem::size_of::<t::Vertex>() as u64,step_mode:wgpu::VertexStepMode::Vertex,attributes:&VERTEX_ATTR},
            wgpu::VertexBufferLayout{array_stride:std::mem::size_of::<t::Instance>() as u64,step_mode:wgpu::VertexStepMode::Instance,attributes:&INSTANCE_ATTR}];
        let pl=device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor{label:Some("PBR pipeline layout"),bind_group_layouts:&[&layout],push_constant_ranges:&[]});
        let pipeline=device.create_render_pipeline(&wgpu::RenderPipelineDescriptor{label:Some("linear HDR PBR"),layout:Some(&pl),
            vertex:wgpu::VertexState{module:&shader,entry_point:"vs_main",buffers:&buffers},
            fragment:Some(wgpu::FragmentState{module:&shader,entry_point:"fs_main",targets:&[Some(wgpu::ColorTargetState{format:HDR,blend:None,write_mask:wgpu::ColorWrites::ALL})]}),
            primitive:wgpu::PrimitiveState{cull_mode:None,..Default::default()},depth_stencil:Some(wgpu::DepthStencilState{format:DEPTH,depth_write_enabled:true,depth_compare:wgpu::CompareFunction::Less,stencil:Default::default(),bias:Default::default()}),
            multisample:Default::default(),multiview:None});
        let spl=device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor{label:Some("shadow layout"),bind_group_layouts:&[&shadow_layout],push_constant_ranges:&[]});
        let shadow_pipeline=device.create_render_pipeline(&wgpu::RenderPipelineDescriptor{label:Some("sun shadow map"),layout:Some(&spl),
            vertex:wgpu::VertexState{module:&shader,entry_point:"vs_shadow",buffers:&buffers},fragment:None,
            primitive:wgpu::PrimitiveState{cull_mode:None,..Default::default()},depth_stencil:Some(wgpu::DepthStencilState{format:SHADOW,depth_write_enabled:true,depth_compare:wgpu::CompareFunction::Less,stencil:Default::default(),bias:wgpu::DepthBiasState{constant:2,slope_scale:1.5,clamp:0.}}),multisample:Default::default(),multiview:None});
        let tone_shader=device.create_shader_module(wgpu::ShaderModuleDescriptor{label:Some("ACES tone mapping"),source:wgpu::ShaderSource::Wgsl(include_str!("tone.wgsl").into())});
        let tone_layout=device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor{label:Some("HDR tone layout"),entries:&[
            wgpu::BindGroupLayoutEntry{binding:0,visibility:wgpu::ShaderStages::FRAGMENT,ty:wgpu::BindingType::Texture{sample_type:wgpu::TextureSampleType::Float{filterable:false},view_dimension:wgpu::TextureViewDimension::D2,multisampled:false},count:None},
            wgpu::BindGroupLayoutEntry{binding:1,visibility:wgpu::ShaderStages::FRAGMENT,ty:wgpu::BindingType::Buffer{ty:wgpu::BufferBindingType::Uniform,has_dynamic_offset:false,min_binding_size:None},count:None}]});
        let tone_bind=tone_bind(&device,&tone_layout,&hdr,&uniform);
        let tpl=device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor{label:Some("tone pipeline layout"),bind_group_layouts:&[&tone_layout],push_constant_ranges:&[]});
        let tone_pipeline=device.create_render_pipeline(&wgpu::RenderPipelineDescriptor{label:Some("HDR to display"),layout:Some(&tpl),
            vertex:wgpu::VertexState{module:&tone_shader,entry_point:"vs_main",buffers:&[]},
            fragment:Some(wgpu::FragmentState{module:&tone_shader,entry_point:"fs_main",targets:&[Some(wgpu::ColorTargetState{format,blend:None,write_mask:wgpu::ColorWrites::ALL})]}),
            primitive:Default::default(),depth_stencil:None,multisample:Default::default(),multiview:None});
        let ix:[Vec<u16>;3]=std::array::from_fn(t::lod_indices);
        let index_counts=std::array::from_fn(|i|ix[i].len() as u32);
        let indices=std::array::from_fn(|i|device.create_buffer_init(&wgpu::util::BufferInitDescriptor{label:Some("seam-safe terrain LOD indices"),contents:bytemuck::cast_slice(&ix[i]),usage:wgpu::BufferUsages::INDEX}));
        let tv=[t::tree_mesh(),t::tree_mesh_lod(true)];
        let tree_counts=std::array::from_fn(|i|tv[i].len() as u32);
        let trees=std::array::from_fn(|i|device.create_buffer_init(&wgpu::util::BufferInitDescriptor{label:Some("instanced tree LOD"),contents:bytemuck::cast_slice(&tv[i]),usage:wgpu::BufferUsages::VERTEX}));
        let rv:[Vec<t::Vertex>;society::COUNT]=std::array::from_fn(robot_mesh);
        let robot_counts=std::array::from_fn(|i|rv[i].len() as u32);
        let robots=std::array::from_fn(|i|device.create_buffer_init(&wgpu::util::BufferInitDescriptor{label:Some("robot avatar mesh"),contents:bytemuck::cast_slice(&rv[i]),usage:wgpu::BufferUsages::VERTEX}));
        let sv=shuttle_mesh();let shuttle_count=sv.len() as u32;
        let shuttle=device.create_buffer_init(&wgpu::util::BufferInitDescriptor{label:Some("electric shuttle"),contents:bytemuck::cast_slice(&sv),usage:wgpu::BufferUsages::VERTEX});
        let cv=carousel_mesh();let carousel_count=cv.len() as u32;
        let carousel=device.create_buffer_init(&wgpu::util::BufferInitDescriptor{label:Some("rotating playground carousel"),contents:bytemuck::cast_slice(&cv),usage:wgpu::BufferUsages::VERTEX});
        let instances=device.create_buffer(&wgpu::BufferDescriptor{label:Some("chunk and tree instances"),size:((t::MAX_ACTIVE+t::MAX_TREES+society::COUNT*2+legacy::PETS+10)*std::mem::size_of::<t::Instance>()) as u64,usage:wgpu::BufferUsages::VERTEX|wgpu::BufferUsages::COPY_DST,mapped_at_creation:false});
        let depth=depth(&device,render_size.0,render_size.1);
        Ok(Self{surface,device,queue,config,pipeline,depth,uniform,bind,shadow,shadow_pipeline,shadow_bind,hdr,tone_pipeline,tone_layout,tone_bind,instances,indices,index_counts,trees,tree_counts,robots,robot_counts,chunks:HashMap::new(),desired:Vec::new(),center:None,worker:Worker::new(),pending:HashMap::new(),epoch:0,blocked:HashSet::new(),geometry_bytes:0,resolution,render_size,stats:perf::Stats::default(),legacy:None,legacy_visible:0,clock:std::time::Instant::now(),shuttle,shuttle_count,carousel,carousel_count,backend})
    }
    pub fn install_legacy(&mut self,path:&std::path::Path)->Result<(),String>{
        let m=legacy::read_mesh(path).map_err(|e|e.to_string())?;
        let bytes=(m.town.len()+m.pets.iter().map(Vec::len).sum::<usize>())*std::mem::size_of::<t::Vertex>();
        if bytes as u64>self.device.limits().max_buffer_size{return Err("Original village exceeds GPU buffer capacity".into());}
        let mut lo=Vec3::splat(f32::INFINITY);let mut hi=Vec3::splat(f32::NEG_INFINITY);
        for v in &m.town{let p=Vec3::from_array(v.pos);lo=lo.min(p);hi=hi.max(p);}
        let town=self.device.create_buffer_init(&wgpu::util::BufferInitDescriptor{label:Some("Original authored town mesh"),contents:bytemuck::cast_slice(&m.town),usage:wgpu::BufferUsages::VERTEX});
        let pets=m.pets.iter().map(|v|(self.device.create_buffer_init(&wgpu::util::BufferInitDescriptor{label:Some("Original robot mesh"),contents:bytemuck::cast_slice(v),usage:wgpu::BufferUsages::VERTEX}),v.len() as u32)).collect();
        log::info!("GTP original village imported: {} triangles, {} robot meshes, {} bytes",m.town.len()/3,m.pets.len(),bytes);
        self.legacy=Some(LegacyGpu{town,town_count:m.town.len() as u32,pets,bounds:(lo,hi)});
        self.center=None;self.chunks.clear();self.geometry_bytes=0;Ok(())
    }
    fn resize_targets(&mut self){
        let size=perf::scaled(self.config.width,self.config.height,self.resolution.scale);
        if size==self.render_size{return;}
        self.render_size=size;self.depth=depth(&self.device,size.0,size.1);
        self.hdr=target(&self.device,size.0,size.1,HDR,"linear HDR scene");
        self.tone_bind=tone_bind(&self.device,&self.tone_layout,&self.hdr,&self.uniform);
    }
    pub fn resize(&mut self,w:u32,h:u32){
        if w==0||h==0{return;}self.config.width=w;self.config.height=h;
        self.surface.configure(&self.device,&self.config);self.resize_targets();
    }
    pub fn frame_interval(&mut self,seconds:f64){if self.resolution.sample(seconds){self.resize_targets();}}
    fn stream(&mut self,x:f64,z:f64){
        let key=t::cell(x,z);
        if self.center!=Some(key){
            self.center=Some(key);self.epoch=self.epoch.wrapping_add(1);self.desired=t::plan(x,z);if self.legacy.is_some(){self.desired.retain(|&(a,b)|!(a>=-5&&a<5&&b>=-5&&b<5));}self.blocked.clear();
            let keep:HashSet<_>=self.desired.iter().copied().collect();
            self.chunks.retain(|k,_|keep.contains(k));
            self.geometry_bytes=self.chunks.values().map(|c|c.bytes).sum();
        }
        // Only accept wanted results. Stale jobs still count against the six-job cap
        // until drained, preventing rapid camera movement from accumulating work.
        for _ in 0..3{
            let Some(c)=self.worker.receive() else{break};
            if self.pending.remove(&c.key)!=Some(c.epoch)||!self.desired.contains(&c.key)||self.chunks.contains_key(&c.key){continue;}
            let bytes=c.bytes();
            let rank=self.desired.iter().position(|k|*k==c.key).unwrap();
            if self.geometry_bytes+bytes>perf::GEOMETRY_BUDGET{
                for k in self.desired[rank+1..].iter().rev(){
                    if let Some(v)=self.chunks.remove(k){self.geometry_bytes-=v.bytes;self.blocked.insert(*k);}
                    if self.geometry_bytes+bytes<=perf::GEOMETRY_BUDGET{break;}
                }
            }
            if self.geometry_bytes+bytes>perf::GEOMETRY_BUDGET{self.blocked.insert(c.key);continue;}
            let vertices=self.device.create_buffer_init(&wgpu::util::BufferInitDescriptor{label:Some("local chunk vertices"),contents:bytemuck::cast_slice(&c.vertices),usage:wgpu::BufferUsages::VERTEX});
            let features=if c.features.is_empty(){None}else{Some((self.device.create_buffer_init(&wgpu::util::BufferInitDescriptor{label:Some("chunk features"),contents:bytemuck::cast_slice(&c.features),usage:wgpu::BufferUsages::VERTEX}),c.features.len() as u32))};
            self.geometry_bytes+=bytes;self.chunks.insert(c.key,GpuChunk{vertices,features,trees:c.trees,bytes,low:c.low,high:c.high});
        }
        for k in self.desired.iter().copied(){
            if self.pending.len()>=MAX_PENDING{break;}
            if self.chunks.contains_key(&k)||self.pending.contains_key(&k)||self.blocked.contains(&k){continue;}
            if !self.worker.request(k,self.epoch){break;}self.pending.insert(k,self.epoch);
        }
    }
    pub fn render(&mut self,cam:&Camera,society:&society::Snapshot,legacy_frame:Option<&legacy::Frame>)->Result<(),wgpu::SurfaceError>{
        let (o,eye,target)=cam.pose();let ex=o[0]+eye.x as f64;let ez=o[1]+eye.z as f64;
        self.stream(ex,ez);
        let view=Mat4::look_at_rh(eye,target,Vec3::Y);
        let proj=Mat4::perspective_rh(48_f32.to_radians(),self.config.width as f32/self.config.height as f32,0.5,1500.);
        let light=Lighting::at(cam.hour);
        let lvp=light.shadow_matrix(target,SHADOW_SIZE);
        let u=Uniform{view_proj:(proj*view).to_cols_array_2d(),light_view_proj:lvp.to_cols_array_2d(),eye:[eye.x,eye.y,eye.z,1.],
            sun:[light.direction.x,light.direction.y,light.direction.z,light.intensity],
            sun_color:[light.color.x,light.color.y,light.color.z,1.],sky:[light.sky.x,light.sky.y,light.sky.z,1.],
            params:[light.exposure,if self.config.format.is_srgb(){0.}else{1.},light.ambient,1./SHADOW_SIZE as f32],
            display:[self.config.width as f32,self.config.height as f32,self.render_size.0 as f32,self.render_size.1 as f32]};
        self.queue.write_buffer(&self.uniform,0,bytemuck::bytes_of(&u));
        let vp=proj*view;
        let keys:Vec<_>=self.desired.iter().copied().filter(|k|self.chunks.contains_key(k)).collect();
        let mut instances=Vec::with_capacity(keys.len()+1024);
        let mut visible=Vec::new();let mut casters=Vec::new();let mut lod=[0usize;3];
        let mut tree_instances=[Vec::new(),Vec::new()];
        for (i,k) in keys.iter().enumerate(){
            let x=(k.0*rust_pet::infinite_map::SIZE) as f64;let z=(k.1*rust_pet::infinite_map::SIZE) as f64;
            let r=t::relative(x,z,o);let c=&self.chunks[k];
            instances.push(t::Instance{offset_scale:[r[0],0.,r[1],1.],rotation:[1.,0.,0.,0.]});
            let min=Vec3::new(r[0]-4.,c.low-0.1,r[1]-4.);
            let max=Vec3::new(r[0]+132.,c.high+0.1,r[1]+132.);
            let dist=(x+64.-ex).hypot(z+64.-ez);
            let level=perf::lod(dist,c.features.is_some());
            let draw=perf::visible(vp,min,max);
            let cast=light.intensity>0.02&&perf::visible(lvp,min,max);
            if draw{visible.push((i,level));lod[level]+=1;}
            if cast{casters.push((i,level));}
            if !(draw||cast)||dist>520.{continue;}
            for tree in &c.trees{
                let xx=x+tree[0];let zz=z+tree[2];let distance=(xx-ex).hypot(zz-ez);
                if distance>430.{continue;}
                let r=t::relative(xx,zz,o);let y=tree[1] as f32;let sc=tree[3] as f32;
                let min=Vec3::new(r[0]-2.*sc,y,r[1]-2.*sc);
                let max=Vec3::new(r[0]+2.*sc,y+6.*sc,r[1]+2.*sc);
                if !perf::visible(vp,min,max)&&!(cast&&perf::visible(lvp,min,max)){continue;}
                tree_instances[usize::from(distance>180.)].push(t::Instance{offset_scale:[r[0],y,r[1],sc],rotation:[1.,0.,0.,0.]});
            }
        }
        let tree_start=keys.len();let tree_mid=tree_start+tree_instances[0].len();
        instances.extend_from_slice(&tree_instances[0]);instances.extend_from_slice(&tree_instances[1]);
        let tree_ranges=[tree_start..tree_mid,tree_mid..instances.len()];
        let tree_end=instances.len();
        let mut robot_ranges:[std::ops::Range<usize>;society::COUNT]=std::array::from_fn(|_|0..0);
        for (id,range) in robot_ranges.iter_mut().enumerate(){
            let start=instances.len();
            for a in society.avatars.iter().take(society::COUNT){
                if a.id!=id||(a.x-ex).hypot(a.z-ez)>600.{continue;}
                let goal=a.goal.index();let mut r=t::relative(a.x,a.z,o);let mut y=a.y as f32+if a.shuttle{0.8}else{0.};let mut yaw=a.yaw;let mut scale=1.0+0.08*(a.mood%4) as f32;
                if let Some(seat)=a.ride_seat{let theta=self.clock.elapsed().as_secs_f32()*0.8;let phi=seat as f32*std::f32::consts::FRAC_PI_2-theta;r[0]+=1.2*phi.cos();r[1]+=1.2*phi.sin();y+=1.35;yaw=-phi;scale=0.42;}
                let min=Vec3::new(r[0]-1.,y,r[1]-1.);let max=Vec3::new(r[0]+1.,y+3.,r[1]+1.);
                if !perf::visible(vp,min,max)&&!perf::visible(lvp,min,max){continue;}
                instances.push(t::Instance{offset_scale:[r[0],y,r[1],scale],rotation:[yaw.cos(),yaw.sin(),(self.clock.elapsed().as_secs_f32()*5.+a.id as f32*1.7).rem_euclid(std::f32::consts::TAU),1.+goal as f32+if a.ride_seat.is_some()||a.shuttle{0.25}else if a.moving{0.5}else{0.}+(a.mood/4) as f32*16.]});
            }
            *range=start..instances.len();
        }
        let shuttle_start=instances.len();
        for a in &society.avatars{if !a.shuttle||(a.x-ex).hypot(a.z-ez)>600.{continue;}let q=t::relative(a.x,a.z,o);
            instances.push(t::Instance{offset_scale:[q[0],a.y as f32,q[1],1.],rotation:[a.yaw.cos(),a.yaw.sin(),(self.clock.elapsed().as_secs_f32()*12.).rem_euclid(std::f32::consts::TAU),-1.]});
        }
        let shuttle_end=instances.len();
        let ride_start=instances.len();
        // At most nine nearby deterministic park sites, with one shared rotating mesh.
        let center=rust_pet::geography::nearest_settlement(cam.x,cam.z).id;
        for dz in -1..=1{for dx in -1..=1{
            let town=rust_pet::geography::settlement(rust_pet::geography::RegionId(center.0+dx,center.1+dz));
            let p=rust_pet::geography::amenity_sites(town)[1];let x=p[0]-4.;let z=p[1]+3.;
            if (x-ex).hypot(z-ez)>430.||x.abs().max(z.abs())<800.{continue;}
            let q=t::relative(x,z,o);let y=t::ground(x,z) as f32;let theta=self.clock.elapsed().as_secs_f32()*0.8;
            instances.push(t::Instance{offset_scale:[q[0],y+0.40,q[1],1.],rotation:[theta.cos(),theta.sin(),0.,0.]});
        }}
        let ride_end=instances.len();
        let mut legacy_draws=Vec::new();let mut legacy_town=None;
        if let Some(m)=&self.legacy{
            let shift=Vec3::new(-o[0] as f32,0.,-o[1] as f32);
            let draw=(ex.abs().max(ez.abs())<1800.)&&perf::visible(vp,m.bounds.0+shift,m.bounds.1+shift);
            let cast=light.intensity>0.02&&(ex.abs().max(ez.abs())<1800.)&&perf::visible(lvp,m.bounds.0+shift,m.bounds.1+shift);
            if draw||cast{let i=instances.len();instances.push(t::Instance{offset_scale:[shift.x,0.,shift.z,1.],rotation:[1.,0.,0.,0.]});legacy_town=Some((i,draw,cast));}
            if let Some(frame)=legacy_frame{
                for p in &frame.pets{
                    if p.at_home||p.id>=m.pets.len()||(p.x-ex).hypot(p.z-ez)>650.{continue;}
                    let q=t::relative(p.x,p.z,o);let y=p.y as f32;let min=Vec3::new(q[0]-2.,y-1.,q[1]-2.);let max=Vec3::new(q[0]+2.,y+3.,q[1]+2.);
                    let draw=perf::visible(vp,min,max);let cast=light.intensity>0.02&&perf::visible(lvp,min,max);
                    if !(draw||cast){continue;}
                    let angle=std::f32::consts::PI-p.yaw;
                    let i=instances.len();instances.push(t::Instance{offset_scale:[q[0],y,q[1],1.],rotation:[angle.cos(),angle.sin(),0.,0.]});
                    legacy_draws.push((p.id,i,draw,cast));
                }
            }
        }
        self.legacy_visible=usize::from(legacy_town.is_some_and(|(_,draw,_)|draw))+legacy_draws.iter().filter(|(_,_,draw,_)|*draw).count();
        let mut draws=0usize;let mut triangles=0usize;
        if !instances.is_empty(){self.queue.write_buffer(&self.instances,0,bytemuck::cast_slice(&instances));}
        let output=self.surface.get_current_texture()?;
        let view=output.texture.create_view(&Default::default());
        let mut enc=self.device.create_command_encoder(&wgpu::CommandEncoderDescriptor{label:Some("GTP frame")});
        let stride=std::mem::size_of::<t::Instance>() as u64;
        // Pass 1: shadow depth; do not bind the depth texture while writing it.
        {
            let mut pass=enc.begin_render_pass(&wgpu::RenderPassDescriptor{label:Some("sun shadow pass"),color_attachments:&[],depth_stencil_attachment:Some(wgpu::RenderPassDepthStencilAttachment{view:&self.shadow,depth_ops:Some(wgpu::Operations{load:wgpu::LoadOp::Clear(1.),store:wgpu::StoreOp::Store}),stencil_ops:None}),occlusion_query_set:None,timestamp_writes:None});
            pass.set_pipeline(&self.shadow_pipeline);pass.set_bind_group(0,&self.shadow_bind,&[]);
            if light.intensity>0.02{
                for &(i,level) in &casters{
                    let k=keys[i];let a=i as u64*stride;
                    pass.set_index_buffer(self.indices[level].slice(..),wgpu::IndexFormat::Uint16);
                    pass.set_vertex_buffer(0,self.chunks[&k].vertices.slice(..));pass.set_vertex_buffer(1,self.instances.slice(a..a+stride));
                    pass.draw_indexed(0..self.index_counts[level],0,0..1);draws+=1;triangles+=self.index_counts[level] as usize/3;
                    if let Some((buffer,count))=&self.chunks[&k].features{pass.set_vertex_buffer(0,buffer.slice(..));pass.draw(0..*count,0..1);draws+=1;triangles+=*count as usize/3;}
                }
                for (level,range) in tree_ranges.iter().enumerate(){if range.is_empty(){continue;}
                    pass.set_vertex_buffer(0,self.trees[level].slice(..));pass.set_vertex_buffer(1,self.instances.slice(range.start as u64*stride..range.end as u64*stride));
                    pass.draw(0..self.tree_counts[level],0..range.len() as u32);draws+=1;triangles+=self.tree_counts[level] as usize/3*range.len();
                }
                for (kind,range) in robot_ranges.iter().enumerate(){if range.is_empty(){continue;}
                    pass.set_vertex_buffer(0,self.robots[kind].slice(..));pass.set_vertex_buffer(1,self.instances.slice(range.start as u64*stride..range.end as u64*stride));
                    pass.draw(0..self.robot_counts[kind],0..range.len() as u32);draws+=1;triangles+=self.robot_counts[kind] as usize/3*range.len();
                }
                if shuttle_end>shuttle_start{
                    pass.set_vertex_buffer(0,self.shuttle.slice(..));pass.set_vertex_buffer(1,self.instances.slice(shuttle_start as u64*stride..shuttle_end as u64*stride));
                    pass.draw(0..self.shuttle_count,0..(shuttle_end-shuttle_start) as u32);draws+=1;triangles+=self.shuttle_count as usize/3*(shuttle_end-shuttle_start);
                }
                if ride_end>ride_start{
                    pass.set_vertex_buffer(0,self.carousel.slice(..));pass.set_vertex_buffer(1,self.instances.slice(ride_start as u64*stride..ride_end as u64*stride));
                    pass.draw(0..self.carousel_count,0..(ride_end-ride_start) as u32);draws+=1;triangles+=self.carousel_count as usize/3*(ride_end-ride_start);
                }
            if let Some(m)=&self.legacy{
                if let Some((i,draw,cast))=legacy_town{if cast{let a=i as u64*stride;pass.set_vertex_buffer(0,m.town.slice(..));pass.set_vertex_buffer(1,self.instances.slice(a..a+stride));pass.draw(0..m.town_count,0..1);draws+=1;triangles+=m.town_count as usize/3;}}
                for &(id,i,draw,cast) in &legacy_draws{if !cast{continue;}let (buf,count)=&m.pets[id];let a=i as u64*stride;pass.set_vertex_buffer(0,buf.slice(..));pass.set_vertex_buffer(1,self.instances.slice(a..a+stride));pass.draw(0..*count,0..1);draws+=1;triangles+=*count as usize/3;}
            }
            }
        }
        // Pass 2: physically based direct light and linear HDR color.
        {
            let mut pass=enc.begin_render_pass(&wgpu::RenderPassDescriptor{label:Some("HDR terrain and trees"),color_attachments:&[Some(wgpu::RenderPassColorAttachment{view:&self.hdr,resolve_target:None,ops:wgpu::Operations{load:wgpu::LoadOp::Clear(wgpu::Color{r:light.sky.x as f64,g:light.sky.y as f64,b:light.sky.z as f64,a:1.}),store:wgpu::StoreOp::Store}})],depth_stencil_attachment:Some(wgpu::RenderPassDepthStencilAttachment{view:&self.depth,depth_ops:Some(wgpu::Operations{load:wgpu::LoadOp::Clear(1.),store:wgpu::StoreOp::Discard}),stencil_ops:None}),occlusion_query_set:None,timestamp_writes:None});
            pass.set_pipeline(&self.pipeline);pass.set_bind_group(0,&self.bind,&[]);
            for &(i,level) in &visible{
                let k=keys[i];let a=i as u64*stride;
                pass.set_index_buffer(self.indices[level].slice(..),wgpu::IndexFormat::Uint16);
                pass.set_vertex_buffer(0,self.chunks[&k].vertices.slice(..));pass.set_vertex_buffer(1,self.instances.slice(a..a+stride));
                pass.draw_indexed(0..self.index_counts[level],0,0..1);draws+=1;triangles+=self.index_counts[level] as usize/3;
                if let Some((buffer,count))=&self.chunks[&k].features{pass.set_vertex_buffer(0,buffer.slice(..));pass.draw(0..*count,0..1);draws+=1;triangles+=*count as usize/3;}
            }
            for (level,range) in tree_ranges.iter().enumerate(){if range.is_empty(){continue;}
                pass.set_vertex_buffer(0,self.trees[level].slice(..));pass.set_vertex_buffer(1,self.instances.slice(range.start as u64*stride..range.end as u64*stride));
                pass.draw(0..self.tree_counts[level],0..range.len() as u32);draws+=1;triangles+=self.tree_counts[level] as usize/3*range.len();
            }
                for (kind,range) in robot_ranges.iter().enumerate(){if range.is_empty(){continue;}
                    pass.set_vertex_buffer(0,self.robots[kind].slice(..));pass.set_vertex_buffer(1,self.instances.slice(range.start as u64*stride..range.end as u64*stride));
                    pass.draw(0..self.robot_counts[kind],0..range.len() as u32);draws+=1;triangles+=self.robot_counts[kind] as usize/3*range.len();
                }
                if shuttle_end>shuttle_start{
                    pass.set_vertex_buffer(0,self.shuttle.slice(..));pass.set_vertex_buffer(1,self.instances.slice(shuttle_start as u64*stride..shuttle_end as u64*stride));
                    pass.draw(0..self.shuttle_count,0..(shuttle_end-shuttle_start) as u32);draws+=1;triangles+=self.shuttle_count as usize/3*(shuttle_end-shuttle_start);
                }
                if ride_end>ride_start{
                    pass.set_vertex_buffer(0,self.carousel.slice(..));pass.set_vertex_buffer(1,self.instances.slice(ride_start as u64*stride..ride_end as u64*stride));
                    pass.draw(0..self.carousel_count,0..(ride_end-ride_start) as u32);draws+=1;triangles+=self.carousel_count as usize/3*(ride_end-ride_start);
                }
            if let Some(m)=&self.legacy{
                if let Some((i,draw,cast))=legacy_town{if draw{let a=i as u64*stride;pass.set_vertex_buffer(0,m.town.slice(..));pass.set_vertex_buffer(1,self.instances.slice(a..a+stride));pass.draw(0..m.town_count,0..1);draws+=1;triangles+=m.town_count as usize/3;}}
                for &(id,i,draw,cast) in &legacy_draws{if !draw{continue;}let (buf,count)=&m.pets[id];let a=i as u64*stride;pass.set_vertex_buffer(0,buf.slice(..));pass.set_vertex_buffer(1,self.instances.slice(a..a+stride));pass.draw(0..*count,0..1);draws+=1;triangles+=*count as usize/3;}
            }
        }
        // Pass 3: tone map the HDR buffer to the display (SDR swapchain).
        {
            let mut pass=enc.begin_render_pass(&wgpu::RenderPassDescriptor{label:Some("ACES display pass"),color_attachments:&[Some(wgpu::RenderPassColorAttachment{view:&view,resolve_target:None,ops:wgpu::Operations{load:wgpu::LoadOp::Clear(wgpu::Color::BLACK),store:wgpu::StoreOp::Store}})],depth_stencil_attachment:None,occlusion_query_set:None,timestamp_writes:None});
            pass.set_pipeline(&self.tone_pipeline);pass.set_bind_group(0,&self.tone_bind,&[]);pass.draw(0..3,0..1);
        }
        self.queue.submit(Some(enc.finish()));output.present();
        self.stats=perf::Stats{fps:self.resolution.fps,frame_ms:self.resolution.frame_ms,scale:self.resolution.scale,resident:self.chunks.len(),pending:self.pending.len(),visible:visible.len(),lod,trees:tree_end-keys.len(),draws:draws+1,triangles:triangles+1,geometry_bytes:self.geometry_bytes,render_target_bytes:self.render_size.0 as usize*self.render_size.1 as usize*12+SHADOW_SIZE as usize*SHADOW_SIZE as usize*4,budget_dropped:self.blocked.len(),width:self.render_size.0,height:self.render_size.1};
        Ok(())
    }
}

fn robot_mesh(id:usize)->Vec<t::Vertex>{
    let mut out=Vec::new();
    let colors=[[0.45,0.65,0.95],[0.95,0.69,0.22],[0.21,0.78,0.52],[0.62,0.42,0.93],[0.94,0.48,0.62],[0.96,0.51,0.25],[0.28,0.78,0.82]];
    let mut cube=|min:Vec3,max:Vec3,color:[f32;3]|{
        let p=[Vec3::new(min.x,min.y,min.z),Vec3::new(max.x,min.y,min.z),Vec3::new(min.x,max.y,min.z),Vec3::new(max.x,max.y,min.z),
               Vec3::new(min.x,min.y,max.z),Vec3::new(max.x,min.y,max.z),Vec3::new(min.x,max.y,max.z),Vec3::new(max.x,max.y,max.z)];
        for face in [[0,2,1,3],[5,7,4,6],[4,6,0,2],[1,3,5,7],[2,6,3,7],[4,0,5,1]]{
            for ids in [[face[0],face[1],face[2]],[face[2],face[1],face[3]]]{
                let n=(p[ids[1]]-p[ids[0]]).cross(p[ids[2]]-p[ids[0]]).normalize().to_array();
                for id in ids{out.push(t::Vertex{pos:p[id].to_array(),normal:n,color});}
            }
        }
    };
    let c=colors[id%colors.len()];let dark=[0.19,0.24,0.30];
    cube(Vec3::new(-0.46,0.56,-0.33),Vec3::new(0.46,1.35,0.33),c);
    cube(Vec3::new(-0.31,0.80,-0.36),Vec3::new(0.31,1.19,-0.33),[0.82,0.87,0.90]);
    cube(Vec3::new(-0.12,0.92,-0.39),Vec3::new(0.12,1.09,-0.36),dark);
    cube(Vec3::new(-0.60,1.42,-0.40),Vec3::new(0.60,2.15,0.40),[0.82-id as f32*0.025,0.85,0.88-id as f32*0.015]);
    cube(Vec3::new(-0.47,1.62,-0.43),Vec3::new(0.47,1.98,-0.40),dark);
    for x in [-0.25,0.12]{cube(Vec3::new(x,1.74,-0.46),Vec3::new(x+0.13,1.89,-0.43),c);}
    cube(Vec3::new(-0.13,1.66,-0.47),Vec3::new(0.13,1.70,-0.44),c);
    for k in 0..(id%4+1){let x=-0.24+k as f32*0.12;cube(Vec3::new(x,1.23,-0.37),Vec3::new(x+0.07,1.29,-0.34),[0.95,0.90,0.62]);}
    for x in [-0.42,0.12]{cube(Vec3::new(x,0.07,-0.23),Vec3::new(x+0.30,0.51,0.23),dark);cube(Vec3::new(x-0.025,0.,-0.34),Vec3::new(x+0.325,0.14,0.25),[0.62,0.68,0.72]);}
    for x in [-0.75,0.50]{cube(Vec3::new(x,0.70,-0.19),Vec3::new(x+0.25,1.30,0.19),c);cube(Vec3::new(x,0.57,-0.20),Vec3::new(x+0.25,0.76,0.20),dark);}
    cube(Vec3::new(-0.04,2.15,-0.04),Vec3::new(0.04,2.40,0.04),dark);
    let w=0.10+(id%3) as f32*0.045;
    cube(Vec3::new(-w,2.40,-w),Vec3::new(w,2.54,w),c);
    out
}

fn shuttle_mesh()->Vec<t::Vertex>{
    let mut v=Vec::new();
    let mut box_at=|a:Vec3,b:Vec3,c:[f32;3]|{
        let p=[Vec3::new(a.x,a.y,a.z),Vec3::new(b.x,a.y,a.z),Vec3::new(a.x,b.y,a.z),Vec3::new(b.x,b.y,a.z),Vec3::new(a.x,a.y,b.z),Vec3::new(b.x,a.y,b.z),Vec3::new(a.x,b.y,b.z),Vec3::new(b.x,b.y,b.z)];
        for f in [[0,2,1,3],[5,7,4,6],[4,6,0,2],[1,3,5,7],[2,6,3,7],[4,0,5,1]]{for tri in [[f[0],f[1],f[2]],[f[2],f[1],f[3]]]{let n=(p[tri[1]]-p[tri[0]]).cross(p[tri[2]]-p[tri[0]]).normalize().to_array();for i in tri{v.push(t::Vertex{pos:p[i].to_array(),normal:n,color:c});}}}
    };
    box_at(Vec3::new(-1.1,0.38,-1.8),Vec3::new(1.1,0.82,1.8),[0.25,0.68,0.72]);
    box_at(Vec3::new(-0.95,0.82,0.8),Vec3::new(0.95,1.28,1.6),[0.23,0.36,0.44]);
    box_at(Vec3::new(-1.04,0.82,-1.55),Vec3::new(1.04,1.0,-0.78),[0.50,0.78,0.80]);
    for x in [-1.09,0.98]{box_at(Vec3::new(x,0.50,-0.76),Vec3::new(x+0.11,0.91,0.65),[0.19,0.32,0.39]);}
    box_at(Vec3::new(-0.98,0.39,-1.88),Vec3::new(0.98,0.53,-1.79),[0.20,0.23,0.26]);
    for x in [-0.88,0.48]{box_at(Vec3::new(x,0.50,-1.83),Vec3::new(x+0.4,0.72,-1.8),[0.98,0.86,0.48]);}
    drop(box_at);
    for x in [-1.15f32,1.15]{for z in [-1.12f32,1.12]{
        for i in 0..16{let a=i as f32*std::f32::consts::TAU/16.;let b=(i+1) as f32*std::f32::consts::TAU/16.;
            let p=|t:f32,xx:f32,r:f32|Vec3::new(xx,0.34+r*t.cos(),z+r*t.sin());
            let l=x-0.16;let r=x+0.16;let col=[0.10,0.12,0.14];
            let mut tri=|a:Vec3,b:Vec3,c:Vec3,color:[f32;3]|{let n=(b-a).cross(c-a).normalize_or_zero().to_array();for q in [a,b,c]{v.push(t::Vertex{pos:q.to_array(),normal:n,color:[color[0]+2.,color[1],color[2]]});}};
            tri(p(a,l,0.34),p(b,l,0.34),p(a,r,0.34),col);tri(p(b,l,0.34),p(b,r,0.34),p(a,r,0.34),col);
            for xx in [l,r]{let hub=if i%4<2{[0.72,0.76,0.80]}else{[0.28,0.31,0.35]};tri(Vec3::new(xx,0.34,z),p(a,xx,0.34),p(b,xx,0.34),hub);}
        }
    }}
    v
}

fn carousel_mesh()->Vec<t::Vertex>{
    let mut out=Vec::new();
    let mut tri=|a:Vec3,b:Vec3,c:Vec3,color:[f32;3]|{let n=(b-a).cross(c-a).normalize_or_zero().to_array();for p in [a,b,c]{out.push(t::Vertex{pos:p.to_array(),normal:n,color});}};
    let n=24;let tau=std::f32::consts::TAU;
    for i in 0..n{
        let a=i as f32*tau/n as f32;let b=(i+1) as f32*tau/n as f32;
        let p=|t:f32,r:f32,y:f32|Vec3::new(t.cos()*r,y,t.sin()*r);
        let c=if i%4<2{[0.95,0.49,0.19]}else{[0.26,0.64,0.74]};
        tri(Vec3::new(0.,0.30,0.),p(b,2.,0.30),p(a,2.,0.30),[0.68,0.50,0.28]);
        tri(p(a,2.,0.),p(a,2.,0.30),p(b,2.,0.),c);tri(p(b,2.,0.),p(a,2.,0.30),p(b,2.,0.30),c);
        tri(Vec3::new(0.,3.1,0.),p(b,2.2,2.2),p(a,2.2,2.2),c);
    }
    drop(tri);
    // Four seats and central support using a small helper.
    for (x,z,w,h,col) in [(0.,0.,0.16,2.6,[0.50,0.54,0.56]),(1.2,0.,0.42,0.9,[0.90,0.32,0.25]),(-1.2,0.,0.42,0.9,[0.25,0.64,0.90]),(0.,1.2,0.42,0.9,[0.35,0.76,0.42]),(0.,-1.2,0.42,0.9,[0.95,0.78,0.25])]{
        let a=Vec3::new(x-w,0.30,z-w);let b=Vec3::new(x+w,h+0.30,z+w);
        let p=[Vec3::new(a.x,a.y,a.z),Vec3::new(b.x,a.y,a.z),Vec3::new(a.x,b.y,a.z),Vec3::new(b.x,b.y,a.z),Vec3::new(a.x,a.y,b.z),Vec3::new(b.x,a.y,b.z),Vec3::new(a.x,b.y,b.z),Vec3::new(b.x,b.y,b.z)];
        for f in [[0,2,1,3],[5,7,4,6],[4,6,0,2],[1,3,5,7],[2,6,3,7],[4,0,5,1]]{for t in [[f[0],f[1],f[2]],[f[2],f[1],f[3]]]{let normal=(p[t[1]]-p[t[0]]).cross(p[t[2]]-p[t[0]]).normalize().to_array();for i in t{out.push(crate::terrain::Vertex{pos:p[i].to_array(),normal,color:col});}}}
    }
    out
}
